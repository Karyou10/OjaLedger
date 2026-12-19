export interface IncomingChannelMessage {
  senderId: string;
  recipientId: string | null;
  accountSid: string | null;
  text: string;
  numMedia: number;
  mediaUrl: string | null;
  mediaContentType: string | null;
  rawParams: Record<string, string>;
}

export interface SendReplyOptions {
  from?: string | null;
  accountSid?: string | null;
}

/**
 * Small channel adapter interface so WhatsApp via Twilio can be swapped
 * for another provider later without changing the parser or ledger logic.
 */
export interface MessagingChannelAdapter {
  readonly name: string;
  parseIncoming(request: Request): Promise<IncomingChannelMessage>;
  verifySignature(request: Request, params: Record<string, string>): boolean;
  buildReplyResponse(replyText: string): Response;
  buildEmptyReplyResponse(): Response;
  sendReply(to: string, text: string, options?: SendReplyOptions): Promise<void>;
}
