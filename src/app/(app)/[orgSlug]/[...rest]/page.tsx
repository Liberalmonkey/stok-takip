import { getTranslations } from "next-intl/server";
import { Construction } from "lucide-react";

export default async function ComingSoonPage() {
  const t = await getTranslations("common");
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center text-muted-foreground">
      <Construction className="size-10 text-primary" />
      <p>{t("comingSoon")}</p>
    </div>
  );
}
