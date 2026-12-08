import Image from "next/image";
import tempoLogo from "@/public/tempo_logo.jpeg";

interface TempoLogoProps {
  size?: number;
  className?: string;
  priority?: boolean;
}

export default function TempoLogo({
  size = 40,
  className = "",
  priority = true,
}: TempoLogoProps) {
  return (
    <span
      className={`relative inline-flex items-center justify-center overflow-hidden bg-black border border-zinc-800/80 shrink-0 ${className}`}
    >
      <Image
        src={tempoLogo}
        alt="Tempo"
        width={size}
        height={size}
        preload={priority}
        className="w-full h-full object-contain object-center"
      />
    </span>
  );
}
