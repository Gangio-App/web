import { For, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import { ColouredText } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useSettingsNavigation } from "../../Settings";
import { ListItem, SearchBox, Toolbar } from "../../_layout/Fields";
import { SettingsCard, SettingsRow } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";

/**
 * Count set bits
 */
function countBits(v: bigint | number) {
  let n = BigInt(v);
  let bits = 0;
  while (n > 0n) {
    bits += Number(n & 1n);
    n >>= 1n;
  }
  return bits;
}

/**
 * Pick which permission set of this channel to change
 */
export function ChannelPermissionsOverview(props: { context: Channel }) {
  const { t } = useLingui();
  const { navigate } = useSettingsNavigation();
  const [search, setSearch] = createSignal("");

  const counts = (roleId: string) => {
    const o = props.context.rolePermissions?.[roleId];
    return { allow: countBits(o?.a || 0), deny: countBits(o?.d || 0) };
  };

  const roles = createMemo(() => {
    const q = search().trim().toLowerCase();
    const ordered = (props.context.server?.orderedRoles ?? []).filter((r) => !q || r.name.toLowerCase().includes(q));
    const has = (id: string) => {
      const c = counts(id);
      return c.allow + c.deny > 0;
    };
    return { active: ordered.filter((r) => has(r.id)), unused: ordered.filter((r) => !has(r.id)) };
  });

  const summary = (roleId: string) => {
    const { allow, deny } = counts(roleId);
    return t`${allow} allowed · ${deny} denied`;
  };

  const defaults = () => {
    const allow = countBits(props.context.defaultPermissions?.a || 0);
    const deny = countBits(props.context.defaultPermissions?.d || 0);
    return allow + deny ? t`${allow} allowed · ${deny} denied` : t`Same as the server`;
  };

  return (
    <Page>
      <SettingsSection
        id="permissions"
        title={<Trans>Channel permissions</Trans>}
        description={<Trans>Override server permissions just for this channel. Anything you don't set is inherited.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="groups"
            title="@everyone"
            description={defaults()}
            chevron
            onClick={() => navigate("permissions/default")}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="roles" title={<Trans>Roles</Trans>}>
        <Toolbar>
          <SearchBox placeholder={t`Search roles`} value={search()} onInput={(e) => setSearch(e.currentTarget.value)} />
        </Toolbar>

        <Show when={roles().active.length}>
          <h3>
            <Trans>With overrides</Trans>
          </h3>
          <SettingsCard>
            <For each={roles().active}>
              {(role) => (
                <ListItem
                  media={<span class="dot" style={{ background: role.colour ?? "var(--md-sys-color-outline-variant)" }} />}
                  title={<ColouredText colour={role.colour ?? undefined}>{role.name}</ColouredText>}
                  subtitle={summary(role.id)}
                  actions={<Symbol size={20}>chevron_right</Symbol>}
                  onClick={() => navigate(`permissions/${role.id}`)}
                />
              )}
            </For>
          </SettingsCard>
        </Show>

        <Show when={roles().unused.length}>
          <h3>
            <Trans>No overrides yet</Trans>
          </h3>
          <SettingsCard>
            <For each={roles().unused}>
              {(role) => (
                <ListItem
                  media={<span class="dot" style={{ background: role.colour ?? "var(--md-sys-color-outline-variant)" }} />}
                  title={<ColouredText colour={role.colour ?? undefined}>{role.name}</ColouredText>}
                  actions={<Symbol size={20}>add</Symbol>}
                  onClick={() => navigate(`permissions/${role.id}`)}
                />
              )}
            </For>
          </SettingsCard>
        </Show>
      </SettingsSection>
    </Page>
  );
}

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    "& h3": {
      margin: "4px 0 0",
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .dot": { width: "22px", height: "22px", borderRadius: "50%", boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.12)" },
  },
});
