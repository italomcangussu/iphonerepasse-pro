import React, { useEffect, useMemo, useState } from 'react';
import { useDisclosure } from '../hooks/useDisclosure';
import { AlertTriangle, Battery, Box, Calculator, Calendar, ChevronLeft, ChevronRight, Download, Edit, MessageCircle, RotateCcw, Send, Smartphone, Store, Tag, Wrench } from 'lucide-react';
import { m, AnimatePresence } from 'framer-motion';
import Modal from './ui/Modal';
import IOSButton from './ui/IOSButton';
import { Stagger } from './motion';
import { CardFeeSettings, Seller, SimulatorTradeInAdjustment, SimulatorTradeInValue, StockItem, StockStatus } from '../types';
import { useToast } from './ui/ToastProvider';
import { formatCurrencyBRL, formatDateTimeBRL } from '../utils/inputMasks';
import { splitObservations } from '../utils/observations';
import {
  formatReservationDayBR,
  isReservationDayExpired,
  resolveReservationSellerName
} from '../utils/reservations';
import { DEFAULT_CARD_FEE_SETTINGS } from '../utils/cardFees';
import type { SimulatedTradeIn } from '../lib/reservationTradeIn';
import { StockSimulatorModal } from './StockSimulatorModal';
import { supportsDeviceRam } from './stock-form/stockDeviceOptions';
import { fetchMediaFiles, fileNameFromUrl, safeBaseName, selectShareMediaUrls, usePreparedShareFiles } from '../utils/stockShareMedia';

interface StockDetailsModalProps {
  open: boolean;
  onClose: () => void;
  onEdit?: () => void;
  onSendToSale?: () => void;
  onReturnToStock?: () => void;
  onEditReservation?: () => void;
  onReleaseReservation?: () => void;
  onSellReserved?: () => void;
  onReserveWithSimulation?: (item: StockItem, tradeIns: SimulatedTradeIn[]) => void;
  isSendingToSale?: boolean;
  isReturningToStock?: boolean;
  isReleasingReservation?: boolean;
  item?: StockItem;
  storeName?: string;
  sellers?: Seller[];
  simulatorTradeInValues?: SimulatorTradeInValue[];
  simulatorTradeInAdjustments?: SimulatorTradeInAdjustment[];
  cardFeeSettings?: CardFeeSettings;
}

type ShareOptions = {
  includePrice: boolean;
  includeSpecs: boolean;
  includeIdentifierMasked: boolean;
  includeObservations: boolean;
  includePhotos: boolean;
  includeVideos: boolean;
};

type StockMedia = { kind: 'photo' | 'video'; url: string };

const NO_VIDEOS: string[] = [];

const maskIdentifier = (value?: string) => {
  const raw = (value || '').trim();
  if (!raw) return '-';
  if (raw.length <= 4) return raw;
  return `${'*'.repeat(Math.max(0, raw.length - 4))}${raw.slice(-4)}`;
};

const isIosDevice = () => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
};

export const StockDetailsModal: React.FC<StockDetailsModalProps> = ({
  open,
  onClose,
  onEdit,
  onSendToSale,
  onReturnToStock,
  onEditReservation,
  onReleaseReservation,
  onSellReserved,
  onReserveWithSimulation,
  isSendingToSale = false,
  isReturningToStock = false,
  isReleasingReservation = false,
  item,
  storeName,
  sellers = [],
  simulatorTradeInValues = [],
  simulatorTradeInAdjustments = [],
  cardFeeSettings = DEFAULT_CARD_FEE_SETTINGS
}) => {
  const [currentMediaIndex, setCurrentMediaIndex] = useState(0);
  const photos = item?.photos || [];
  const videos = item?.videos || NO_VIDEOS;
  const media: StockMedia[] = [
    ...photos.map((url): StockMedia => ({ kind: 'photo', url })),
    ...videos.map((url): StockMedia => ({ kind: 'video', url }))
  ];
  const currentMedia = media[currentMediaIndex];

  useEffect(() => {
    if (open) setCurrentMediaIndex(0);
  }, [open, item]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!open || media.length <= 1) return;
      if (e.key === 'ArrowLeft') handlePrev();
      if (e.key === 'ArrowRight') handleNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, media.length, currentMediaIndex]);

  const handleNext = () => {
    setCurrentMediaIndex((prev) => (prev + 1) % media.length);
  };

  const handlePrev = () => {
    setCurrentMediaIndex((prev) => (prev - 1 + media.length) % media.length);
  };
  const toast = useToast();
  const { isOpen: isShareModalOpen, open: openShareModal, close: closeShareModal } = useDisclosure();
  const { isOpen: isSimulatorModalOpen, open: openSimulatorModal, close: closeSimulatorModal } = useDisclosure();
  const [isSharing, setIsSharing] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [shareOptions, setShareOptions] = useState<ShareOptions>({
    includePrice: true,
    includeSpecs: true,
    includeIdentifierMasked: true,
    includeObservations: true,
    includePhotos: true,
    includeVideos: true
  });

  useEffect(() => {
    if (!item) return;
    setShareOptions((prev) => ({
      ...prev,
      includePhotos: item.photos.length > 0,
      includeVideos: (item.videos || []).length > 0
    }));
  }, [item]);

  const shareMessage = useMemo(() => {
    if (!item) return '';
    const lines: string[] = [];
    lines.push(`*${item.model}*`);

    if (shareOptions.includeSpecs) {
      lines.push(`Condição: ${item.condition}`);
      if (supportsDeviceRam(item.type) && item.ram) {
        lines.push(`Memória RAM: ${item.ram}`);
      }
      lines.push(`Capacidade: ${item.capacity || '-'}`);
      lines.push(`Cor: ${item.color || '-'}`);
      if (typeof item.batteryHealth === 'number') {
        lines.push(`Bateria: ${item.batteryHealth}%`);
      }
      lines.push(`Loja: ${storeName || '-'}`);
    }

    if (shareOptions.includePrice) {
      lines.push(`Preço: ${formatCurrencyBRL(item.sellPrice)}`);
    }

    if (shareOptions.includeIdentifierMasked && item.imei) {
      lines.push(`Identificação (mascarada): ${maskIdentifier(item.imei)}`);
    }

    if (shareOptions.includeObservations) {
      const rawObs = item.observations || item.notes;
      const obsLines = splitObservations(rawObs);
      if (obsLines.length > 0) {
        lines.push('Observações:');
        obsLines.forEach((obs) => lines.push(`• ${obs}`));
      } else {
        lines.push('Observações: Sem observações.');
      }
    }

    return lines.join('\n');
  }, [item, shareOptions, storeName]);

  const shareMediaUrls = useMemo(
    () => (item ? selectShareMediaUrls(item, shareOptions) : []),
    [item, shareOptions]
  );
  const shareBaseName = safeBaseName(item?.model || '');
  const { files: preparedShareFiles, isPreparing: isPreparingShare } = usePreparedShareFiles(
    shareMediaUrls,
    shareBaseName,
    isShareModalOpen
  );

  if (!item) return null;

  const repairCosts = item.costs?.reduce((acc, cost) => acc + cost.amount, 0) || 0;
  const totalCost = item.purchasePrice + repairCosts;
  const profit = item.sellPrice - totalCost;
  const entryDate = formatDateTimeBRL(item.entryDate);
  const reservation = item.reservation || null;
  const isReservationExpired = isReservationDayExpired(reservation?.expiresAt, new Date());
  const reservationDate = formatDateTimeBRL(reservation?.reservedAt);
  const reservationExpiresLabel = formatReservationDayBR(reservation?.expiresAt) || 'Sem validade';
  const reservationSellerName = resolveReservationSellerName(reservation, sellers);
  const statusBadgeClass =
    item.status === StockStatus.PREPARATION
      ? 'ios-badge-orange'
      : item.status === StockStatus.RESERVED
        ? 'ios-badge bg-amber-100 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300'
        : 'ios-badge-green';

  const allMediaUrls = [...item.photos, ...videos];
  const canShareFiles = (files: File[]) =>
    files.length > 0 &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files });

  const handleShareViaWhatsApp = async () => {
    setIsSharing(true);
    try {
      if (canShareFiles(preparedShareFiles)) {
        try {
          await navigator.share({ title: item.model, text: shareMessage, files: preparedShareFiles });
          toast.success('Conteúdo preparado para compartilhamento.');
          closeShareModal();
          return;
        } catch {
          // fallback to WhatsApp deep-link below
        }
      }

      const encoded = encodeURIComponent(shareMessage);
      window.open(`https://wa.me/?text=${encoded}`, '_blank', 'noopener,noreferrer');

      if (shareMediaUrls.length > 0) {
        toast.info('WhatsApp aberto. Baixando fotos e vídeos para você anexar na conversa...');
        await handleDownloadMedia(shareMediaUrls);
      } else {
        toast.success('WhatsApp aberto com a mensagem do aparelho.');
      }
      closeShareModal();
    } catch {
      toast.error('Não foi possível iniciar o compartilhamento.');
    } finally {
      setIsSharing(false);
    }
  };

  const handleDownloadMedia = async (urls: string[]) => {
    if (urls.length === 0) {
      toast.info('Este aparelho não possui fotos nem vídeos cadastrados.');
      return;
    }

    setIsDownloading(true);
    try {
      const onIOS = isIosDevice();

      if (onIOS) {
        try {
          const files = await fetchMediaFiles(urls, shareBaseName);
          if (canShareFiles(files)) {
            await navigator.share({
              title: `Fotos e vídeos ${item.model}`,
              text: 'Use "Salvar em Fotos" para enviar ao rolo da câmera.',
              files
            });
            toast.info('No menu de compartilhamento, escolha "Salvar em Fotos" para enviar ao rolo da câmera.');
            return;
          }
        } catch {
          // fallback para download/abertura de abas
        }
      }

      let fallbackOpened = 0;

      for (let index = 0; index < urls.length; index += 1) {
        const photoUrl = urls[index];
        try {
          const response = await fetch(photoUrl);
          if (!response.ok) throw new Error('download-failed');
          const blob = await response.blob();
          const objectUrl = URL.createObjectURL(blob);

          const anchor = document.createElement('a');
          anchor.href = objectUrl;
          anchor.download = fileNameFromUrl(photoUrl, `${shareBaseName}-${index + 1}`);
          anchor.rel = 'noopener';
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();

          setTimeout(() => URL.revokeObjectURL(objectUrl), 500);
        } catch {
          window.open(photoUrl, '_blank', 'noopener,noreferrer');
          fallbackOpened += 1;
        }
      }

      if (fallbackOpened > 0) {
        toast.info('Alguns arquivos foram abertos em nova aba para salvar manualmente.');
      } else {
        toast.success(`Download de ${urls.length} arquivo(s) iniciado.`);
      }

      if (onIOS) {
        toast.info('No iPhone, toque e segure na foto ou no vídeo e escolha "Salvar em Fotos" quando necessário.');
      }
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Detalhes do Aparelho"
        size="xl"
        footer={
          <div className="space-y-2">
            {item.status === StockStatus.PREPARATION && onSendToSale && (
              <IOSButton
                variant="primary"
                onClick={onSendToSale}
                loading={isSendingToSale}
                leftIcon={<Send size={16} />}
                className="w-full"
              >
                Enviar para venda
              </IOSButton>
            )}
            {item.status === StockStatus.IN_USE && onReturnToStock && (
              <IOSButton
                variant="primary"
                onClick={onReturnToStock}
                loading={isReturningToStock}
                leftIcon={<RotateCcw size={16} />}
                className="w-full"
              >
                Devolver ao estoque
              </IOSButton>
            )}
            {item.status === StockStatus.RESERVED && onSellReserved && (
              <IOSButton variant="primary" onClick={onSellReserved} leftIcon={<Tag size={16} />} className="w-full">
                Vender reservado
              </IOSButton>
            )}
            <div className="grid grid-cols-2 gap-2">
              <IOSButton variant="secondary" onClick={() => openSimulatorModal()} leftIcon={<Calculator size={16} />}>
                Simulador
              </IOSButton>
              <IOSButton variant="secondary" onClick={() => openShareModal()} leftIcon={<MessageCircle size={16} />}>
                Compartilhar
              </IOSButton>
              {item.status === StockStatus.RESERVED && onReleaseReservation && (
                <IOSButton
                  variant="secondary"
                  onClick={onReleaseReservation}
                  loading={isReleasingReservation}
                  leftIcon={<RotateCcw size={16} />}
                >
                  Liberar reserva
                </IOSButton>
              )}
              {item.status === StockStatus.RESERVED && onEditReservation && (
                <IOSButton variant="secondary" onClick={onEditReservation} leftIcon={<Edit size={16} />}>
                  Editar reserva
                </IOSButton>
              )}
              <IOSButton
                variant="secondary"
                onClick={() => void handleDownloadMedia(allMediaUrls)}
                loading={isDownloading}
                leftIcon={<Download size={16} />}
                className={!onEdit ? 'col-span-2' : ''}
              >
                {videos.length > 0 ? 'Baixar fotos e vídeos' : 'Baixar fotos'}
              </IOSButton>
              {onEdit && (
                <IOSButton variant="primary" onClick={onEdit} leftIcon={<Edit size={16} />}>
                  Editar
                </IOSButton>
              )}
            </div>
          </div>
        }
      >
        <div className="space-y-6">
          <div className={`relative rounded-ios-xl overflow-hidden flex items-center justify-center group ${
            media.length > 0
              ? 'bg-black/5 dark:bg-black h-[50vh] min-h-[300px] max-h-[600px]'
              : 'bg-gray-100/80 dark:bg-surface-dark-200 h-28'
          }`}>
            {currentMedia ? (
              <div className="relative w-full h-full flex items-center justify-center p-2">
                {currentMedia.kind === 'video' ? (
                  <video
                    key={currentMedia.url}
                    src={`${currentMedia.url}#t=0.1`}
                    controls
                    playsInline
                    preload="metadata"
                    className="max-w-full max-h-full w-auto h-auto shadow-lg"
                    aria-label={`${item?.model} - vídeo ${currentMediaIndex - photos.length + 1}`}
                  />
                ) : (
                  <AnimatePresence mode="wait" initial={false}>
                    <m.img
                      key={currentMedia.url}
                      src={currentMedia.url}
                      initial={{ opacity: 0, scale: 0.95, x: 20 }}
                      animate={{ opacity: 1, scale: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 1.05, x: -20 }}
                      transition={{ 
                        type: "spring",
                        stiffness: 300,
                        damping: 30,
                        opacity: { duration: 0.2 }
                      }}
                      drag="x"
                      dragConstraints={{ left: 0, right: 0 }}
                      dragElastic={0.7}
                      onDragEnd={(_, info) => {
                        const swipeThreshold = 50;
                        if (info.offset.x > swipeThreshold) handlePrev();
                        else if (info.offset.x < -swipeThreshold) handleNext();
                      }}
                      className="max-w-full max-h-full w-auto h-auto object-contain cursor-grab active:cursor-grabbing shadow-lg"
                      alt={`${item?.model} - foto ${currentMediaIndex + 1}`}
                    />
                  </AnimatePresence>
                )}

                {media.length > 1 && (
                  <>
                    <button
                      onClick={handlePrev}
                      className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/30 text-white hover:bg-black/50 transition-colors backdrop-blur-sm"
                      aria-label="Mídia anterior"
                    >
                      <ChevronLeft size={24} />
                    </button>
                    <button
                      onClick={handleNext}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/30 text-white hover:bg-black/50 transition-colors backdrop-blur-sm"
                      aria-label="Próxima mídia"
                    >
                      <ChevronRight size={24} />
                    </button>
                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5">
                      {media.map((_, i) => (
                        <div
                          key={i}
                          className={`w-1.5 h-1.5 rounded-full transition-all ${
                            i === currentMediaIndex ? 'bg-white w-4' : 'bg-white/40'
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-gray-400 dark:text-surface-dark-400">
                <Smartphone size={28} className="opacity-50" />
                <span className="text-ios-caption font-medium uppercase tracking-wider">Sem fotos</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-1 gap-4">

            <div className="space-y-3">
              <div>
                <h3 className="text-xl font-bold text-gray-900 dark:text-white">{item.model}</h3>
                <p className="text-sm text-gray-500 dark:text-surface-dark-500">
                  {[supportsDeviceRam(item.type) && item.ram ? `${item.ram} RAM` : null, item.capacity, item.color].filter(Boolean).join(' · ') || 'Sem detalhes'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <span className="ios-badge-blue">{item.condition}</span>
                <span className={statusBadgeClass}>{item.status}</span>
                {isReservationExpired && (
                  <span className="ios-badge bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-300">
                    Reserva vencida
                  </span>
                )}
                <span className={item.hasBox ? 'ios-badge-blue' : 'ios-badge bg-gray-200 text-gray-700 dark:bg-surface-dark-300 dark:text-surface-dark-600'}>
                  <Box size={12} className="mr-1" /> {item.hasBox ? 'Com caixa' : 'Sem caixa'}
                </span>
              </div>

              {item.status === StockStatus.RESERVED && reservation && (
                <div className={`rounded-ios-lg border p-4 ${
                  isReservationExpired
                    ? 'border-red-200 bg-red-50 dark:border-red-900/40 dark:bg-red-900/20'
                    : 'border-amber-200 bg-amber-50 dark:border-amber-900/40 dark:bg-amber-900/20'
                }`}>
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">Reserva</p>
                      <p className="text-base font-bold text-gray-900 dark:text-white">{reservation.customerName}</p>
                      <p className="text-sm text-gray-600 dark:text-surface-dark-600">{reservation.customerPhone}</p>
                    </div>
                    {isReservationExpired && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-300">
                        <AlertTriangle size={14} />
                        Vencida
                      </span>
                    )}
                  </div>
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                    {reservationSellerName && (
                      <p className="text-gray-700 dark:text-surface-dark-700">
                        <span className="font-semibold">Responsável:</span> {reservationSellerName}
                      </p>
                    )}
                    <p className="text-gray-700 dark:text-surface-dark-700">
                      <span className="font-semibold">Reservado em:</span> {reservationDate}
                    </p>
                    <p className="text-gray-700 dark:text-surface-dark-700">
                      <span className="font-semibold">Validade:</span> {reservationExpiresLabel}
                    </p>
                    <p className="text-gray-700 dark:text-surface-dark-700">
                      <span className="font-semibold">Sinal:</span>{' '}
                      {typeof reservation.depositAmount === 'number' && reservation.depositAmount > 0
                        ? formatCurrencyBRL(reservation.depositAmount)
                        : 'Não informado'}
                    </p>
                    <p className="text-gray-700 dark:text-surface-dark-700">
                      <span className="font-semibold">Forma:</span>{' '}
                      {(reservation.depositParts?.length ?? 0) > 1
                        ? reservation.depositParts!.map((part) => `${formatCurrencyBRL(part.amount)} (${part.method})`).join(' + ')
                        : reservation.depositPaymentMethod || 'Não informada'}
                    </p>
                    {reservation.tradeIn && (
                      <p className="text-gray-700 dark:text-surface-dark-700 sm:col-span-2">
                        <span className="font-semibold">Troca:</span> {reservation.tradeIn.description}
                        {reservation.tradeIn.value > 0 ? ` · ${formatCurrencyBRL(reservation.tradeIn.value)}` : ''}
                      </p>
                    )}
                  </div>
                  {reservation.notes && (
                    <p className="mt-3 text-sm text-gray-700 dark:text-surface-dark-700">
                      <span className="font-semibold">Observacoes:</span> {reservation.notes}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="ios-card p-3">
                  <p className="text-xs text-gray-500 dark:text-surface-dark-500 mb-1">IMEI/Serial</p>
                  <p className="font-mono text-gray-800 dark:text-surface-dark-700 break-all">{item.imei || '-'}</p>
                </div>
                <div className="ios-card p-3">
                  <p className="text-xs text-gray-500 dark:text-surface-dark-500 mb-1">Loja</p>
                  <p className="font-medium text-gray-800 dark:text-surface-dark-700 flex items-center gap-1">
                    <Store size={14} />
                    {storeName || '-'}
                  </p>
                </div>
                <div className="ios-card p-3">
                  <p className="text-xs text-gray-500 dark:text-surface-dark-500 mb-1">Entrada</p>
                  <p className="font-medium text-gray-800 dark:text-surface-dark-700 flex items-center gap-1">
                    <Calendar size={14} />
                    {entryDate}
                  </p>
                </div>
                <div className="ios-card p-3">
                  <p className="text-xs text-gray-500 dark:text-surface-dark-500 mb-1">Bateria</p>
                  <p className="font-medium text-gray-800 dark:text-surface-dark-700 flex items-center gap-1">
                    <Battery size={14} />
                    {item.batteryHealth ? `${item.batteryHealth}%` : '-'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <Stagger className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Stagger.Item>
              <div className="ios-card p-4 h-full">
                <p className="text-xs text-gray-500 dark:text-surface-dark-500 mb-1">Custo Base</p>
                <p className="font-bold text-gray-900 dark:text-white tabular-nums">{formatCurrencyBRL(item.purchasePrice)}</p>
              </div>
            </Stagger.Item>
            <Stagger.Item>
              <div className="ios-card p-4 h-full">
                <p className="text-xs text-gray-500 dark:text-surface-dark-500 mb-1">Custos Extras</p>
                <p className="font-bold text-gray-900 dark:text-white tabular-nums">{formatCurrencyBRL(repairCosts)}</p>
              </div>
            </Stagger.Item>
            <Stagger.Item>
              <div className="ios-card p-4 h-full">
                <p className="text-xs text-gray-500 dark:text-surface-dark-500 mb-1">Custo Total</p>
                <p className="font-bold text-gray-900 dark:text-white tabular-nums">{formatCurrencyBRL(totalCost)}</p>
              </div>
            </Stagger.Item>
            <Stagger.Item>
              <div className="ios-card p-4 h-full">
                <p className="text-xs text-gray-500 dark:text-surface-dark-500 mb-1">Venda</p>
                <p className="font-bold text-gray-900 dark:text-white tabular-nums">{formatCurrencyBRL(item.sellPrice)}</p>
              </div>
            </Stagger.Item>
            <Stagger.Item className="md:col-span-2">
              <div className="ios-card p-4 h-full">
                <p className="text-xs text-gray-500 dark:text-surface-dark-500 mb-1">Lucro Estimado</p>
                <p className={`font-bold tabular-nums ${profit >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                  {formatCurrencyBRL(profit)}
                </p>
              </div>
            </Stagger.Item>
          </Stagger>

          <div className="ios-card p-4">
            <p className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2 mb-2">
              <Tag size={16} />
              Observações
            </p>
            {item.observations || item.notes ? (
              <div className="space-y-1">
                {splitObservations(item.observations || item.notes).map((obs, idx) => (
                  <p key={idx} className="text-sm text-gray-700 dark:text-surface-dark-700 leading-snug break-words">
                    • {obs}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500 dark:text-surface-dark-500">Sem observações.</p>
            )}
          </div>

          <div className="ios-card p-4">
            <p className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2 mb-2">
              <Wrench size={16} />
              Histórico de Custos
            </p>
            {(item.costs || []).length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-surface-dark-500">Nenhum custo adicional registrado.</p>
            ) : (
              <div className="space-y-2">
                {item.costs.map((cost) => (
                  <div
                    key={cost.id}
                    className="flex items-center justify-between rounded-ios border border-gray-200 dark:border-surface-dark-300 px-3 py-2"
                  >
                    <div>
                      <p className="text-sm font-medium text-gray-800 dark:text-surface-dark-700">{cost.description}</p>
                      <p className="text-xs text-gray-500 dark:text-surface-dark-500">{formatDateTimeBRL(cost.date)}</p>
                    </div>
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">{formatCurrencyBRL(cost.amount)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      <StockSimulatorModal
        open={isSimulatorModalOpen}
        onClose={() => closeSimulatorModal()}
        item={item}
        simulatorTradeInValues={simulatorTradeInValues}
        simulatorTradeInAdjustments={simulatorTradeInAdjustments}
        cardFeeSettings={cardFeeSettings}
        onReserve={onReserveWithSimulation}
      />

      <Modal
        open={isShareModalOpen}
        onClose={() => closeShareModal()}
        title="Compartilhar via WhatsApp"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <IOSButton variant="secondary" onClick={() => closeShareModal()}>
              Cancelar
            </IOSButton>
            <IOSButton variant="primary" onClick={handleShareViaWhatsApp} loading={isSharing || isPreparingShare}>
              {isPreparingShare ? 'Preparando fotos e vídeos…' : 'Abrir WhatsApp'}
            </IOSButton>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600 dark:text-surface-dark-600">Selecione o que deseja enviar para o cliente:</p>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-surface-dark-700">
            <input
              type="checkbox"
              checked={shareOptions.includeSpecs}
              onChange={(e) => setShareOptions((prev) => ({ ...prev, includeSpecs: e.target.checked }))}
            />
            Especificações do aparelho
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-surface-dark-700">
            <input
              type="checkbox"
              checked={shareOptions.includePrice}
              onChange={(e) => setShareOptions((prev) => ({ ...prev, includePrice: e.target.checked }))}
            />
            Preço
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-surface-dark-700">
            <input
              type="checkbox"
	              checked={shareOptions.includeIdentifierMasked}
	              onChange={(e) => setShareOptions((prev) => ({ ...prev, includeIdentifierMasked: e.target.checked }))}
	            />
	            Identificação mascarada
	          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-surface-dark-700">
            <input
              type="checkbox"
              checked={shareOptions.includeObservations}
              onChange={(e) => setShareOptions((prev) => ({ ...prev, includeObservations: e.target.checked }))}
            />
            Observações
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-surface-dark-700">
            <input
              type="checkbox"
              checked={shareOptions.includePhotos}
              onChange={(e) => setShareOptions((prev) => ({ ...prev, includePhotos: e.target.checked }))}
              disabled={item.photos.length === 0}
            />
            Fotos ({item.photos.length})
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-surface-dark-700">
            <input
              type="checkbox"
              checked={shareOptions.includeVideos}
              onChange={(e) => setShareOptions((prev) => ({ ...prev, includeVideos: e.target.checked }))}
              disabled={videos.length === 0}
            />
            Vídeos ({videos.length})
          </label>
        </div>
      </Modal>
    </>
  );
};
