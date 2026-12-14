import { styled } from "styled-system/jsx";

export const Panel = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "0 var(--gap-md) var(--gap-md) 0",
    width: "360px",
  },
});

export const Header = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "var(--gap-md) 4px 4px var(--gap-md)",
  },
});

export const HeaderIcon = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "38px",
    height: "38px",
    borderRadius: "12px",
    flexShrink: 0,
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
  },
});

export const Title = styled("div", {
  base: {
    fontSize: "16px",
    fontWeight: 800,
    color: "var(--md-sys-color-on-surface)",
  },
});

export const Sub = styled("div", {
  base: {
    fontSize: "12.5px",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

export const CloseButton = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "32px",
    height: "32px",
    borderRadius: "10px",
    border: "none",
    cursor: "pointer",
    flexShrink: 0,
    color: "var(--md-sys-color-on-surface-variant)",
    background: "transparent",
    "&:hover": {
      background:
        "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    },
  },
});

export const List = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "0 0 0 var(--gap-md)",
  },
});

export const Card = styled("div", {
  base: {
    overflow: "hidden",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
  },
});

export const Body = styled("div", {
  base: {
    padding: "6px 4px",
    maxHeight: "260px",
    overflow: "hidden",
    pointerEvents: "none",
  },
});

export const Actions = styled("div", {
  base: {
    display: "flex",
    gap: "6px",
    padding: "8px 10px",
    borderTop:
      "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
  },
});

export const ActionButton = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "5px",
    padding: "5px 10px",
    borderRadius: "8px",
    border: "none",
    cursor: "pointer",
    fontSize: "12.5px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface-variant)",
    background:
      "color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "&:hover": {
      color: "var(--md-sys-color-on-surface)",
      background:
        "color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent)",
    },
    "&[data-danger]:hover": {
      color: "var(--md-sys-color-error)",
      background:
        "color-mix(in srgb, var(--md-sys-color-error) 14%, transparent)",
    },
  },
});

export const Center = styled("div", {
  base: { display: "grid", placeItems: "center", padding: "40px 0" },
});

export const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    padding: "48px 24px",
    textAlign: "center",
  },
});

export const EmptyIcon = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "56px",
    height: "56px",
    borderRadius: "50%",
    color: "var(--md-sys-color-primary)",
    background:
      "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
  },
});

export const EmptyTitle = styled("div", {
  base: {
    fontSize: "15px",
    fontWeight: 800,
    color: "var(--md-sys-color-on-surface)",
  },
});

export const EmptyText = styled("div", {
  base: {
    fontSize: "13px",
    lineHeight: 1.45,
    color: "var(--md-sys-color-on-surface-variant)",
  },
});
