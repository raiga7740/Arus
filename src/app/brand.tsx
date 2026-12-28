import { Waves } from "lucide-react";
import styles from "./shell.module.css";

export function Brand() {
  return (
    <span className={styles.brand}>
      <Waves size={24} aria-hidden="true" />
      Arus
    </span>
  );
}
