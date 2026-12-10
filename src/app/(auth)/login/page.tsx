import { getTranslations } from "next-intl/server";
import { Boxes } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const t = await getTranslations();
  const { next } = await searchParams;
  const nextPath = typeof next === "string" ? next : "/";

  return (
    <main className="flex min-h-svh items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center justify-center gap-2">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Boxes className="size-5" />
          </div>
          <span className="font-heading text-xl font-medium">{t("common.appName")}</span>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-lg">{t("auth.signInTitle")}</CardTitle>
            <CardDescription>{t("auth.signInSubtitle")}</CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm next={nextPath} />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
