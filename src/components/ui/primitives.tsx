import type { ElementType, ReactNode } from "react";

export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="eyebrow">{children}</p>;
}

export function DisplayHeading({
  as: Tag = "h2",
  children,
  className = "",
}: {
  as?: ElementType;
  children: ReactNode;
  className?: string;
}) {
  return <Tag className={`display-heading ${className}`.trim()}>{children}</Tag>;
}

export function EditorialIntro({
  label,
  title,
  description,
  className = "",
}: {
  label: string;
  title: ReactNode;
  description?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`editorial-intro ${className}`.trim()}>
      <SectionLabel>{label}</SectionLabel>
      <DisplayHeading>{title}</DisplayHeading>
      {description ? <p>{description}</p> : null}
    </header>
  );
}
