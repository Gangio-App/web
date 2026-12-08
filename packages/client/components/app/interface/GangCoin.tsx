/**
 * Gang Coin (GC) icon
 */
export function GangCoin(props: { size: number; class?: string }) {
  return (
    <img
      src="/assets/web/gang-coin.webp"
      alt="GC"
      width={props.size}
      height={props.size}
      draggable={false}
      class={props.class}
      style={{
        width: `${props.size}px`,
        height: `${props.size}px`,
        "flex-shrink": 0,
        "object-fit": "contain",
        "vertical-align": "middle",
      }}
    />
  );
}
