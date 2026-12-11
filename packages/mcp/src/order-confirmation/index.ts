export {
  detectCustomerLanguage,
  resolveReplyLanguage,
  type CustomerLanguage,
} from "./language";
export { matchConfirmationPhrase, type PhraseIntent } from "./phrases";
export {
  buildInitialConfirmationMessage,
  buildReminderMessage,
  buildConfirmedMessage,
  buildCancelledMessage,
  buildEscalationCustomerMessage,
  buildAddressUpdatedMessage,
  buildQuestionAnswer,
  buildAdminEscalationMessage,
  buildAdminNoReplyMessage,
  buildMerchantCancelledCustomerMessage,
  type OrderMessageContext,
  type QuestionTopic,
} from "./templates";
export {
  classifyCustomerReply,
  type CustomerReplyIntent,
  type ClassifySource,
  type ClassifyCustomerReplyResult,
} from "./classify";
