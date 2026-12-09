import type { GameState } from "@mare/engine";
import { useState } from "react";
import { useTranslate } from "../i18n/i18n.tsx";
import { downloadSave, readSave, saveCode } from "../state/storage.ts";

/** Menu: levar a partida para outro aparelho (arquivo ou código). */
export const SaveExport = ({ game }: { readonly game: GameState }) => {
  const t = useTranslate();
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(await saveCode(game));
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  };
  return (
    <details className="game-menu__achievements">
      <summary className="ink-button">{t("transfer.title")}</summary>
      <p className="letter__note">{t("transfer.hint")}</p>
      <div className="transfer__actions">
        <button type="button" className="ink-button" onClick={() => downloadSave(game)}>
          {t("transfer.download")}
        </button>
        <button type="button" className="ink-button" onClick={() => void copy()}>
          {status === "copied" ? t("transfer.copied") : t("transfer.copy")}
        </button>
      </div>
      {status === "failed" && <p className="captain-table__warning">{t("transfer.copyFailed")}</p>}
    </details>
  );
};

/** Tela inicial: abrir uma partida que veio de outro aparelho. */
export const SaveImport = ({ onLoad }: { readonly onLoad: (game: GameState) => void }) => {
  const t = useTranslate();
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  const open = async (text: string): Promise<void> => {
    const game = await readSave(text);
    if (game === null) {
      setError(true);
      return;
    }
    setError(false);
    onLoad(game);
  };
  return (
    <details className="transfer">
      <summary className="ink-button">{t("transfer.import")}</summary>
      <p className="letter__note">{t("transfer.importHint")}</p>
      <label className="transfer__file ink-button">
        {t("transfer.pickFile")}
        <input
          type="file"
          accept=".mtsave,application/json,text/plain"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file !== undefined) void file.text().then(open);
          }}
        />
      </label>
      <textarea
        className="transfer__code"
        rows={3}
        value={code}
        placeholder={t("transfer.pastePlaceholder")}
        onChange={(event) => {
          setCode(event.target.value);
          setError(false);
        }}
      />
      <button type="button" className="ink-button ink-button--primary" disabled={code.trim() === ""} onClick={() => void open(code)}>
        {t("transfer.openCode")}
      </button>
      {error && (
        <p className="captain-table__warning" role="alert">
          {t("transfer.invalid")}
        </p>
      )}
    </details>
  );
};
