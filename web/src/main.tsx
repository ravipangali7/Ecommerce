import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { bootstrapAuth } from "./lib/api";

void bootstrapAuth().then(() => {
  createRoot(document.getElementById("root")!).render(<App />);
});
