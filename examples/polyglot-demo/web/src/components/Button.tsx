import { clsx } from "@/utils/clsx";

export const Button = (props: { primary?: boolean }) => {
  return clsx(props.primary ? "btn btn-primary" : "btn", props.primary && "shadow");
};
