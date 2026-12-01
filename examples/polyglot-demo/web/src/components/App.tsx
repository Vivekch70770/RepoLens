import { formatName } from "../utils/format";
import { Button } from "./Button";

export interface AppProps { name: string }

export function App({ name }: AppProps) {
  return formatName(name) && Button;
}
