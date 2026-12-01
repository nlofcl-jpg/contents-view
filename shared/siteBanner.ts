export const MAX_BANNER_MESSAGE_LENGTH = 160;
export const MAX_BANNER_LINK_LENGTH = 500;

export type SiteBanner = {
  message: string;
  link_url: string;
  is_visible: boolean;
};

export const DEFAULT_SITE_BANNER: SiteBanner = {
  message: "트렌디아에 가입하고 다양한 콘텐츠 트렌드를 한 곳에서 확인하세요.",
  link_url: "",
  is_visible: true,
};

export function normalizeSiteBannerBrand(message: string) {
  if (message === "컨텐츠뷰에 가입 하고 다양한 컨텐츠 트렌드를 한 곳에서 확인하세요.") return DEFAULT_SITE_BANNER.message;
  return message.replace(/contents\s*view/gi, "TRENDIA").replace(/(?:컨텐츠|콘텐츠)\s*뷰/g, "트렌디아");
}

export function getBannerLink(value: string): string | null {
  const link = value.trim();
  if (link.length > MAX_BANNER_LINK_LENGTH || /[\x00-\x20\x7f\\]/.test(link)) return null;
  if (/^\/(?!\/)/.test(link)) return link;
  if (!/^https:\/\//i.test(link)) return null;
  try {
    const url = new URL(link);
    return url.protocol === "https:" && !url.username && !url.password ? link : null;
  } catch {
    return null;
  }
}
