import AppAuthGate from "@/components/AppAuthGate";
import QuantWorkbench from "@/components/QuantWorkbench";

export default function HomePage() {
  return (
    <AppAuthGate>
      <QuantWorkbench />
    </AppAuthGate>
  );
}
