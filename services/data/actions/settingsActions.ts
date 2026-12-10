// Ações de configurações da empresa: perfil + horário de atendimento (lido pelo
// n8n em crm_ai_entry_settings), taxas de cartão e mensagem automática de reserva.
import type { BusinessProfile, CardFeeSettings, ReservationMessageSettings, StoreLocation } from '../../../types';
import { normalizeCardFeeSettings } from '../../../utils/cardFees';
import { normalizeBusinessHours, normalizeSpecialBusinessHours } from '../../../utils/businessHours';
import { mapReservationMessageSettings } from '../mappers';
import type { DataClient, StateSetter } from './types';

export interface SettingsActionsDeps {
  client: DataClient;
  stores: StoreLocation[];
  setBusinessProfile: StateSetter<BusinessProfile>;
  setCardFeeSettings: StateSetter<CardFeeSettings>;
  setReservationMessageSettings: StateSetter<ReservationMessageSettings>;
}

export const createSettingsActions = ({
  client,
  stores,
  setBusinessProfile,
  setCardFeeSettings,
  setReservationMessageSettings
}: SettingsActionsDeps) => {
  const updateBusinessProfile = async (profile: BusinessProfile) => {
    // Upsert
    const { error } = await client.from('business_profile').upsert({
        id: '1', // singleton
        name: profile.name, cnpj: profile.cnpj, phone: profile.phone, email: profile.email, address: profile.address, instagram: profile.instagram, logo_url: profile.logoUrl, primary_color: profile.primaryColor
    });
    if (error) {
        console.error('Error updating business profile:', error);
        throw error;
    }

    const storeId = profile.storeId
      || stores[0]?.id
      || String((await client.rpc('resolve_crm_default_store_id')).data || '').trim();

    if (storeId) {
      const { error: aiSettingsError } = await client
        .from('crm_ai_entry_settings')
        .upsert({
          store_id: storeId,
          business_hours: normalizeBusinessHours(profile.businessHours),
          special_business_hours: normalizeSpecialBusinessHours(profile.specialBusinessHours),
          updated_at: new Date().toISOString(),
        });

      if (aiSettingsError) {
        console.error('Error updating business hours:', aiSettingsError);
        throw aiSettingsError;
      }
    }

    setBusinessProfile({
      ...profile,
      storeId,
      businessHours: normalizeBusinessHours(profile.businessHours),
      specialBusinessHours: normalizeSpecialBusinessHours(profile.specialBusinessHours),
    });
  };

  const updateCardFeeSettings = async (settings: CardFeeSettings): Promise<void> => {
    const normalized = normalizeCardFeeSettings(settings);
    const { error } = await client
      .from('card_fee_settings')
      .upsert({
        id: 'default',
        visa_master_rates: normalized.visaMasterRates,
        other_rates: normalized.otherRates,
        link_rates: normalized.linkRates,
        debit_rate: normalized.debitRate
      });

    if (error) throw error;
    setCardFeeSettings(normalized);
  };

  const updateReservationMessageSettings = async (
    settings: ReservationMessageSettings
  ): Promise<void> => {
    const template = String(settings.template ?? '').trim();
    if (!template) throw new Error('Informe o texto da mensagem automática da reserva.');

    const { data, error } = await client
      .from('reservation_message_settings')
      .upsert({
        id: 'default',
        template,
        send_by_default: settings.sendByDefault !== false
      })
      .select('*')
      .single();

    if (error) throw error;
    setReservationMessageSettings(mapReservationMessageSettings(data));
  };

  return { updateBusinessProfile, updateCardFeeSettings, updateReservationMessageSettings };
};
