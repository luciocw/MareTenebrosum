import type { NationId } from "@mare/engine";
import { flagDataUrl } from "../nations.ts";

interface FlagProps {
  readonly nation: NationId;
  /** Escala inteira sobre os 15×10 pixels da bandeira. */
  readonly scale?: number;
}

export const Flag = ({ nation, scale = 3 }: FlagProps) => (
  <img className="flag" src={flagDataUrl(nation)} width={15 * scale} height={10 * scale} alt="" draggable={false} />
);
