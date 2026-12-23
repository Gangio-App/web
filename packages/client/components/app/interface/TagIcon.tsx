import sprite from "../../ui/assets/tag-icons.svg?url";

/** One of the server tag badges: two-tone, drawn in the colour around it */
export function TagIcon(props: { name: string; size: number }) {
  return (
    <svg width={props.size} height={props.size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ display: "block", "flex-shrink": 0 }}>
      <use href={`${sprite}#${props.name}`} />
    </svg>
  );
}
