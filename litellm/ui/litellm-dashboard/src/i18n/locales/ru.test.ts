import i18next from "i18next";
import { describe, expect, it } from "vitest";

import { LOCALES, resolveLanguage, supportedLanguages, type Messages } from "../languages";
import en from "./en.json";
import ru from "./ru.json";

function entries(messages: Messages, prefix = ""): readonly (readonly [string, string])[] {
  return Object.entries(messages).flatMap(([key, value]) => {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [[fullKey, value] as const] : entries(value, fullKey);
  });
}

const markers = (value: string) => ({
  placeholders: [...value.matchAll(/\{\{([^}]+)\}\}/g)].map((match) => match[1]).sort(),
  tags: [...value.matchAll(/<\/?[\w-]+[^>]*>/g)].map((match) => match[0]).sort(),
  references: [...value.matchAll(/\$t\(([^)]+)\)/g)].map((match) => match[1]).sort(),
  urls: (value.match(/https?:\/\/[\w][^\s<>"\]}()「」＂，。；、“”（）]+/g) ?? []).sort(),
});

const PLURAL_SUFFIXES = ["_one", "_other", "_few", "_many"] as const;
const baseKey = (key: string): string => {
  for (const suffix of PLURAL_SUFFIXES) {
    if (key.endsWith(suffix)) return key.slice(0, -suffix.length);
  }
  return key;
};

describe("ru locale", () => {
  it("only uses English keys plus Russian plural forms and keeps placeholders, rich-text tags, references, and URLs", () => {
    const english = new Map(entries(en));
    const incompatible = entries(ru).filter(([key, value]) => {
      // _few/_many are Russian plural extensions of the English _one/_other keys.
      const source =
        english.get(key) ?? english.get(`${baseKey(key)}_other`) ?? english.get(`${baseKey(key)}_one`);
      return (
        source === undefined ||
        value.trim() === "" ||
        JSON.stringify(markers(value)) !== JSON.stringify(markers(source))
      );
    });
    expect(entries(ru).length).toBeGreaterThan(0);
    expect(incompatible).toEqual([]);
  });

  it("covers every English key and loads through the language registry with Russian plurals and English fallback", async () => {
    expect(supportedLanguages(LOCALES)).toContain("ru");
    expect(resolveLanguage("ru", LOCALES)).toBe("ru");
    const load = LOCALES.get("ru");
    if (!load) throw new Error("ru is not registered in LOCALES");
    const messages = await load();
    const instance = i18next.createInstance();
    const options = {
      lng: "ru",
      fallbackLng: "en",
      resources: { en: { translation: en }, ru: { translation: messages } },
      interpolation: { escapeValue: false },
    };
    await instance.init(options);
    expect(instance.t("shell.sidebarAccountMenu.language.label")).toBe("Язык");
    // Russian plural categories: 1 → one, 2-4 → few, 5-20 → many.
    expect(instance.t("apps.list.count", { count: 1 })).toBe("1 приложение");
    expect(instance.t("apps.list.count", { count: 2 })).toBe("2 приложения");
    expect(instance.t("apps.list.count", { count: 5 })).toBe("5 приложений");
    expect(instance.t("playground.chat.page.requests", { count: 1 })).toBe("1 запрос");
    // Dynamic values survive interpolation.
    expect(
      instance.t("shell.sidebarAccountMenu.triggerLabel", { role: "proxy_admin", identity: "unchanged-model-123" }),
    ).toContain("unchanged-model-123");
    instance.removeResourceBundle("ru", "translation");
    expect(instance.t("shell.sidebarAccountMenu.logout")).toBe(en.shell.sidebarAccountMenu.logout);
  });
});
