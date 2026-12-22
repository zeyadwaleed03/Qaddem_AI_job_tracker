"use client";

import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function PasswordInput(props: Omit<ComponentProps<typeof Input>, "type">) {
  const t = useTranslations("authUi");
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-control">
      <Input {...props} type={visible ? "text" : "password"} dir="ltr"
        autoCapitalize="none" spellCheck={false} />
      <Button type="button" variant="ghost" size="icon" aria-label={t(visible ? "hidePassword" : "showPassword")}
        disabled={props.disabled} onClick={() => setVisible(value => !value)}>
        {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
      </Button>
    </div>
  );
}
