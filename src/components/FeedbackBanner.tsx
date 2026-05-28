type FeedbackBannerProps = {
  tone: "success" | "error" | "info";
  message: string;
};

export function FeedbackBanner({ tone, message }: FeedbackBannerProps) {
  return <div className={`notice notice-${tone}`}>{message}</div>;
}