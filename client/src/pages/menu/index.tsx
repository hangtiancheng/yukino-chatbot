import SettingsBar from "@/components/settings-bar";
import { setTokenAtom } from "@/stores/auth";
import { useSetAtom } from "jotai";
import { LogOut, MessageSquare, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

function Menu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setToken = useSetAtom(setTokenAtom);

  const handleLogout = () => {
    setToken(null);
    toast.success(t("auth.logout_success"));
    navigate("/login");
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-2 sm:px-6">
          <div className="flex items-center gap-1 sm:gap-3">
            <div className="flex size-10 items-center justify-center rounded-full bg-primary/10">
              <Sparkles className="size-5 text-primary" />
            </div>
            <h1 className="text-base font-normal sm:text-xl">
              {t("menu.title")}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <SettingsBar />
            <Separator
              orientation="vertical"
              className="hidden h-6 sm:mx-2 sm:block"
            />
            <Button variant="ghost" onClick={handleLogout}>
              <LogOut data-icon="inline-start" />
              <span className="sr-only sm:not-sr-only">{t("auth.logout")}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl">
          <div className="mb-6 text-center sm:mb-12">
            <h2 className="mb-4 text-2xl font-normal sm:text-4xl">
              {t("menu.welcome")}
            </h2>
            <p className="text-base text-muted-foreground sm:text-lg">
              {t("menu.select_app")}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Link to="/ai-chat" className="rounded-xl">
              <Card className="group h-full cursor-pointer transition-all duration-200 hover:border-primary hover:shadow-lg">
                <CardContent className="p-4 sm:p-8">
                  <div className="flex items-start gap-5">
                    <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 transition-colors group-hover:bg-primary">
                      <MessageSquare className="size-7 text-primary transition-colors group-hover:text-primary-foreground" />
                    </div>
                    <div>
                      <h3 className="mb-2 text-lg font-medium transition-colors group-hover:text-primary">
                        {t("menu.ai_chat")}
                      </h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {t("menu.ai_chat_desc")}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Card className="opacity-60">
              <CardContent className="p-4 sm:p-8">
                <div className="flex items-start gap-5">
                  <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-muted">
                    <span className="text-2xl text-muted-foreground">+</span>
                  </div>
                  <div>
                    <h3 className="mb-2 text-lg font-medium text-muted-foreground">
                      {t("menu.more_features")}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {t("menu.coming_soon")}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      <footer className="border-t bg-background py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-2 text-sm text-muted-foreground sm:px-6">
          <span>
            © {new Date().getFullYear()} {t("menu.title")}
          </span>
        </div>
      </footer>
    </div>
  );
}

export default Menu;
