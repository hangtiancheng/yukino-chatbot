import { useAuth } from "@/hooks/queries";
import SettingsBar from "@/components/settings-bar";
import { setTokenAtom } from "@/stores/auth";
import { useForm } from "@tanstack/react-form";
import { useSetAtom } from "jotai";
import { MessageSquare } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import z from "zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .max(254, "auth.email_invalid")
    .email("auth.email_invalid"),
  password: z
    .string()
    .min(8, "auth.password_required")
    .max(128, "auth.password_required"),
});

function getErrorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "";
}

function Login() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setToken = useSetAtom(setTokenAtom);
  const loginMutation = useAuth("login");

  const form = useForm({
    defaultValues: {
      email: "",
      password: "",
    },
    validators: {
      onChange: loginSchema,
    },
    onSubmit: ({ value }) => {
      loginMutation.mutate(
        { email: value.email, password: value.password },
        {
          onSuccess: ({ code, token, message }) => {
            if (code === 1000 && token) {
              setToken(token);
              toast.success(t("auth.login_success"));
              navigate("/menu");
            } else {
              toast.error(message || t("auth.login_failed"));
            }
          },
          onError: () => {
            toast.error(t("auth.login_failed"));
          },
        },
      );
    },
  });

  return (
    <div className="flex min-h-dvh flex-col bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="flex justify-end px-3 pt-3">
        <SettingsBar />
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-center p-3">
        <Card className="w-full max-w-105 gap-0 py-4 shadow-none sm:py-6">
          <CardHeader className="pt-1 pb-4 text-center sm:pt-10">
            <div className="mb-1 flex justify-center sm:mb-6">
              <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 sm:size-16">
                <MessageSquare className="size-6 text-primary sm:size-8" />
              </div>
            </div>
            <h2 className="text-2xl font-normal">{t("auth.login")}</h2>
            <p className="text-sm text-muted-foreground sm:mt-2">
              {t("auth.continue_with")}
            </p>
          </CardHeader>
          <CardContent className="px-5 pb-2 sm:px-10 sm:pb-10">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                form.handleSubmit();
              }}
            >
              <FieldGroup className="gap-6">
                <form.Field name="email">
                  {(field) => {
                    const error = getErrorMessage(field.state.meta.errors[0]);
                    return (
                      <Field data-invalid={!field.state.meta.isValid}>
                        <FieldLabel htmlFor={field.name}>
                          {t("auth.email")}
                        </FieldLabel>
                        <Input
                          id={field.name}
                          type="email"
                          autoComplete="username"
                          maxLength={254}
                          placeholder={t("auth.email_required")}
                          aria-invalid={!field.state.meta.isValid}
                          className="h-12"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(e) => field.handleChange(e.target.value)}
                        />
                        {error && <FieldError>{t(error)}</FieldError>}
                      </Field>
                    );
                  }}
                </form.Field>

                <form.Field name="password">
                  {(field) => {
                    const error = getErrorMessage(field.state.meta.errors[0]);
                    return (
                      <Field data-invalid={!field.state.meta.isValid}>
                        <FieldLabel htmlFor={field.name}>
                          {t("auth.password")}
                        </FieldLabel>
                        <Input
                          id={field.name}
                          type="password"
                          autoComplete="current-password"
                          maxLength={128}
                          placeholder={t("auth.password_required")}
                          aria-invalid={!field.state.meta.isValid}
                          className="h-12"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(e) => field.handleChange(e.target.value)}
                        />
                        {error && <FieldError>{t(error)}</FieldError>}
                      </Field>
                    );
                  }}
                </form.Field>

                <div className="flex items-center justify-between gap-3 sm:pt-4">
                  <Link
                    to="/register"
                    className="text-sm font-medium text-primary hover:opacity-80"
                  >
                    {t("auth.no_account")}
                  </Link>
                  <Button
                    type="submit"
                    className="h-11 press-feedback px-4 sm:px-6"
                    disabled={loginMutation.isPending}
                  >
                    {loginMutation.isPending
                      ? t("auth.signing_in")
                      : t("common.next")}
                  </Button>
                </div>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default Login;
