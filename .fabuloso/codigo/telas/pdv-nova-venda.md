# /pdv/nova-venda — pages/PDV.tsx
Layout/guardas: ProtectedLayout · ProtectedRoute · Rota declarada em: App.tsx

## Árvore de componentes
- PDV — pages/PDV.tsx
  - AddCustomerModal — components/AddCustomerModal.tsx
    - IOSButton (ui)
    - Modal (ui)
  - AddSellerModal — components/AddSellerModal.tsx
    - IOSButton (ui)
    - Modal (ui)
  - BasicPaymentModal — pages/pdv/payment/SimplePaymentModals.tsx
    - EntryAccountSelect — pages/pdv/payment/EntryAccountSelect.tsx
    - Modal (ui)
    - NetAmountInput — pages/pdv/payment/EntryAccountSelect.tsx
    - SubmitFooter — pages/pdv/payment/SimplePaymentModals.tsx
  - CardPaymentModal — pages/pdv/payment/CardPaymentModal.tsx
    - EntryAccountSelect — pages/pdv/payment/EntryAccountSelect.tsx
    - Modal (ui)
    - NetAmountInput — pages/pdv/payment/EntryAccountSelect.tsx
  - ClientRefundPanel — pages/pdv/summary/ClientRefundPanel.tsx
    - ImmediateRefundFields — pages/pdv/summary/ClientRefundPanel.tsx
    - OwedBanner — pages/pdv/summary/ClientRefundPanel.tsx
    - PayableDebtFields — pages/pdv/summary/ClientRefundPanel.tsx
  - CompletionChecklist — pages/pdv/summary/CompletionChecklist.tsx
  - DebitCardPaymentModal — pages/pdv/payment/SimplePaymentModals.tsx
    - EntryAccountSelect — pages/pdv/payment/EntryAccountSelect.tsx
    - Modal (ui)
    - NetAmountInput — pages/pdv/payment/EntryAccountSelect.tsx
    - SubmitFooter — pages/pdv/payment/SimplePaymentModals.tsx
  - DebtPaymentModal — pages/pdv/payment/SimplePaymentModals.tsx
    - Modal (ui)
    - SubmitFooter — pages/pdv/payment/SimplePaymentModals.tsx
  - DiscountModal — pages/pdv/payment/DiscountModal.tsx
    - Modal (ui)
  - DuplicateImeiModal — pages/pdv/DuplicateImeiModal.tsx
    - Modal (ui)
  - FinishSalePanel — pages/pdv/summary/FinishSalePanel.tsx
    - CardSurchargeHint — pages/pdv/summary/FinishSalePanel.tsx
    - DraftButtons — pages/pdv/summary/FinishSalePanel.tsx
  - NegotiationPanel — pages/pdv/summary/NegotiationPanel.tsx
    - CartPriceList — pages/pdv/summary/NegotiationPanel.tsx
    - PriceNotes — pages/pdv/summary/NegotiationPanel.tsx
    - SingleItemPrice — pages/pdv/summary/NegotiationPanel.tsx
  - PaidTotals — pages/pdv/summary/SummaryTotals.tsx
    - SummaryLine — pages/pdv/summary/SummaryTotals.tsx
  - PaymentMethodsSection — pages/pdv/summary/PaymentMethodsSection.tsx
    - PaymentError — pages/pdv/summary/PaymentMethodsSection.tsx
    - PaymentListItem — pages/pdv/summary/PaymentListItem.tsx
      - PaymentDescription — pages/pdv/summary/PaymentListItem.tsx
    - PaymentTypeButtons — pages/pdv/summary/PaymentMethodsSection.tsx
    - TradeInPaymentRow — pages/pdv/summary/PaymentMethodsSection.tsx
  - PdvNotices — pages/pdv/steps/PdvNotices.tsx
    - DraftNotice — pages/pdv/steps/PdvNotices.tsx
    - EditModeNotice — pages/pdv/steps/PdvNotices.tsx
  - PdvStepNav — pages/pdv/steps/PdvStepNav.tsx
  - ProductCartCard — pages/pdv/cart/ProductCartCard.tsx
    - CartList — pages/pdv/cart/ProductCartCard.tsx
      - CartItemCard — pages/pdv/cart/ProductCartCard.tsx
    - Combobox (ui)
    - ConditionToggle — pages/pdv/cart/ProductCartCard.tsx
    - EmptyStockNotice — pages/pdv/cart/ProductCartCard.tsx
  - SaleParticipantsCard — pages/pdv/steps/SaleParticipantsCard.tsx
    - ClientPicker — pages/pdv/steps/SaleParticipantsCard.tsx
      - Combobox (ui)
    - Combobox (ui)
    - CommissionField — pages/pdv/steps/SaleParticipantsCard.tsx
  - SaleSuccessScreen — pages/pdv/success/SaleSuccessScreen.tsx
    - CareContractModal — components/care/CareContractModal.tsx
      - CareLogo — components/care/CareLogo.tsx
      - DevicePicker — components/care/CareContractModal.tsx
      - FlowBody — components/care/CareContractModal.tsx
      - FlowFooter — components/care/CareContractModal.tsx
      - Modal (ui)
    - ReceiptPrintFormatModal — pages/pdv/success/ReceiptPrintFormatModal.tsx
      - Modal (ui)
    - SaleCelebration — components/motion/SaleCelebration.tsx
    - SaleReceiptPrintArea — pages/pdv/receipt/SaleReceiptPrintArea.tsx
      - SaleReceipt80mm — pages/pdv/receipt/SaleReceipt80mm.tsx
      - SaleReceiptA4 — pages/pdv/receipt/SaleReceiptA4.tsx
    - SuccessActions — pages/pdv/success/SaleSuccessScreen.tsx
    - SuccessHeadline — pages/pdv/success/SaleSuccessScreen.tsx
    - WhatsAppSendFailure — components/WhatsAppSendFailure.tsx
      - Banner (ui)
  - StepActionsBar — pages/pdv/steps/StepActionsBar.tsx
    - NextButton — pages/pdv/steps/StepActionsBar.tsx
  - StockFormModal — components/StockFormModal.tsx
    - Combobox (ui)
    - DeviceCatalogManagerModal — components/stock-form/DeviceCatalogManagerModal.tsx
      - CatalogRow — components/stock-form/DeviceCatalogManagerModal.tsx
      - Modal (ui)
    - Modal (ui)
    - PermissionRequest — components/pwa/PermissionRequest.tsx
    - PhotoTileControls — components/StockFormModal.tsx
    - StockVideoSection — components/stock-form/StockVideoSection.tsx
  - StoreWarrantyCard — pages/pdv/cart/StoreWarrantyCard.tsx
    - WarrantyRow — pages/pdv/cart/StoreWarrantyCard.tsx
  - SummaryTotals — pages/pdv/summary/SummaryTotals.tsx
    - SummaryLine — pages/pdv/summary/SummaryTotals.tsx
  - TradeInCard — pages/pdv/cart/TradeInCard.tsx
    - TradeInItemCard — pages/pdv/cart/TradeInCard.tsx
      - ReservationTradeInStatus — pages/pdv/cart/TradeInCard.tsx
      - TradeInBadges — pages/pdv/cart/TradeInCard.tsx

## Hooks
- useCareContractFlow — components/care/useCareContractFlow.ts → care_contracts(s) · rpc care_create_contract, care_quote_for_sale_item
- useSaleItemCareState — components/care/useCareContractFlow.ts → care_contracts(s) · rpc care_quote_for_sale_item
- useStockPhotoQueue — components/stock-form/useStockPhotoQueue.ts → —
- useStockVideoUploads — components/stock-form/useStockVideoUploads.ts → —
- useIsMobile — components/ui/Modal.tsx → —
- useFeedback — components/ui/ToastProvider.tsx → —
- useToast — components/ui/ToastProvider.tsx → —
- useListboxPosition — components/ui/useListboxPosition.ts → —
- useAuth — contexts/AuthContext.tsx → —
- usePermissions — contexts/PermissionsContext.tsx → —
- useAsyncHandler — hooks/useAsyncHandler.ts → —
- useDialogA11y — hooks/useDialogA11y.ts → —
- useDisclosure — hooks/useDisclosure.ts → —
- useReceiptPrint — hooks/useReceiptPrint.ts → —
- useReceiptPrinting — pages/pdv/success/useReceiptPrinting.ts → —
- useReceiptWhatsApp — pages/pdv/success/useReceiptWhatsApp.ts → app_user_activity_logs(i) · edge send-receipt-whatsapp
- useSaleReceiptDelivery — pages/pdv/success/useSaleReceiptDelivery.ts → app_user_activity_logs(i) · edge send-receipt-whatsapp
- useData — services/dataContext.tsx → —
- useReceiptLogo — utils/receiptLogo.ts → —

## Dados alcançados
| Recurso | Operações | Onde |
|---|---|---|
| edge admin-provision-user | — | services/adminProvision.ts:72 |
| edge send-receipt-whatsapp | — | utils/sendReceiptWhatsApp.ts:30, utils/sendReceiptWhatsApp.ts:37 |
| rpc care_create_contract | — | services/careApi.ts:62 |
| rpc care_quote_for_sale_item | — | services/careApi.ts:56 |
| tabela app_user_activity_logs | insert | services/telemetry.ts:72 |
| tabela care_contracts | select | services/careApi.ts:83 |
