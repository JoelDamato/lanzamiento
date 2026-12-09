import { useReveal } from "@/hooks/useReveal";

interface RevealProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}

/** Hace aparecer el contenido con una animación suave al entrar en pantalla. */
const Reveal = ({ children, delay = 0, className = "" }: RevealProps) => {
  const { ref, shown } = useReveal<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={`reveal ${shown ? "reveal--in" : ""} ${className}`}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
};

export default Reveal;
