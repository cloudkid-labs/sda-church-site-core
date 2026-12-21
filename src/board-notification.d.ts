export type BoardNotificationScreenshot = { path: string; label: string; contentId?: string };
export type BoardNotificationSite = {
  name: string; origin: string; email?: string; address?: string;
  loginPath?: string; screenshots?: readonly BoardNotificationScreenshot[];
};
export type BoardNotificationEnquiry = {
  topic: string; name: string; email?: string; phone?: string; message?: string;
  submittedAt: string; recordId?: string;
};
export type BoardNotificationOptions = { inlineContentIds?: readonly string[]; showHostedImages?: boolean };
export function boardNotificationUrl(origin: string, path: string): string;
export function renderBoardNotification(
  site: BoardNotificationSite,
  enquiry: BoardNotificationEnquiry,
  options?: BoardNotificationOptions,
): { subject: string; text: string; html: string };
export function renderBeigeBoardNotification(
  site: BoardNotificationSite,
  enquiry: BoardNotificationEnquiry,
): { subject: string; text: string; html: string };
