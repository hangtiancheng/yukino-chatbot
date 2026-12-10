import SettingsBar from "@/components/settings-bar";
import { setTokenAtom } from "@/stores/auth";
import { useSetAtom } from "jotai";
import { LogOut, MessageSquare, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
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
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-full bg-primary/10">
              <Sparkles className="size-5 text-primary" />
            </div>
            <h1 className="text-xl font-normal">{t("menu.title")}</h1>
          </div>
          <div className="flex items-center gap-2">
            <SettingsBar />
            <Separator orientation="vertical" className="mx-2 h-6" />
            <Button variant="ghost" onClick={handleLogout}>
              <LogOut data-icon="inline-start" />
              {t("auth.logout")}
            </Button>
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-8">
        <div className="w-full max-w-4xl">
          <div className="mb-12 text-center">
            <h2 className="mb-4 text-4xl font-normal">{t("menu.welcome")}</h2>
            <p className="text-lg text-muted-foreground">
              {t("menu.select_app")}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Card
              className="group cursor-pointer transition-all duration-200 hover:border-primary hover:shadow-lg"
              onClick={() => navigate("/ai-chat")}
            >
              <CardContent className="p-8">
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

            <Card className="opacity-60">
              <CardContent className="p-8">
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
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 text-sm text-muted-foreground">
          <span>
            © {new Date().getFullYear()} {t("menu.title")}
          </span>
          <div className="flex gap-6">
            <span className="cursor-pointer hover:text-foreground">
              {t("menu.privacy_policy")}
            </span>
            <span className="cursor-pointer hover:text-foreground">
              {t("menu.terms_of_service")}
            </span>
            <span className="cursor-pointer hover:text-foreground">
              {t("menu.help")}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default Menu;
