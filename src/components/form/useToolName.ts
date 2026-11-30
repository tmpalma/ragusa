import type { ToolId } from "../../data/toolStats";
import { useLocale } from "../../i18n/LocaleContext";

export function useToolName() {
  const { t } = useLocale();
  return (id: ToolId) => t(`rules.tool.${id}`);
}
