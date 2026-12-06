import { cn } from "../cn";

/** Logotipo institucional en recuadro blanco (como en el prototipo). */
export function Escudo({
  logo,
  className,
  imgClassName,
}: {
  logo: "itszn" | "tecnm";
  className?: string;
  imgClassName?: string;
}) {
  const alt = logo === "itszn" ? "Instituto Tecnológico Superior Zacatecas Norte" : "Tecnológico Nacional de México";
  return (
    <span
      className={cn(
        "flex h-[45px] w-[47px] flex-none items-center justify-center overflow-hidden rounded-[10px] bg-white",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/logos/${logo}.png`} alt={alt} className={cn("h-9 w-[39px] object-contain", imgClassName)} />
    </span>
  );
}
