import React from "react";
import { App } from "@/components/App";
import "./utils/format";

export function render(): void {
  console.log(React.version, App);
}
