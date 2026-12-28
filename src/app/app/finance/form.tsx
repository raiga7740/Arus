import { randomUUID } from "node:crypto";
import { FinanceFormClient, type FinanceFormProps } from "./form-client";

export function FinanceForm(props: Omit<FinanceFormProps, "initialKey">) {
  return <FinanceFormClient {...props} initialKey={randomUUID()} />;
}
