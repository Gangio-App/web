import { createFormControl, createFormGroup } from "solid-forms";
import { Show, createEffect, createMemo, createSignal, on, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useQuery, useQueryClient } from "@tanstack/solid-query";
import { API, User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { frameFor } from "@revolt/common/lib/gangio";
import { Avatar, CircularProgress, Form2 } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useSettingsNavigation } from "../../Settings";

type ImageValue = string | File[] | null;

/**
 * Inline profile editor: the card looks like your profile,
 * click the banner or avatar to change them, type to edit text.
 */
export function UserProfileEditor(props: { user: User }) {
  const { t } = useLingui();
  const client = useClient();
  const queryClient = useQueryClient();
  const { navigate } = useSettingsNavigation();

  const profile = useQuery(() => ({
    queryKey: ["profile", props.user.id],
    queryFn: () => props.user.fetchProfile(),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  }));

  /* eslint-disable solid/reactivity */
  const form = createFormGroup({
    displayName: createFormControl(props.user.displayName),
    avatar: createFormControl<ImageValue>(props.user.animatedAvatarURL),
    banner: createFormControl<ImageValue>(null),
    bio: createFormControl(""),
  });
  /* eslint-enable solid/reactivity */

  const [initialBio, setInitialBio] = createSignal<readonly [string]>();

  // What the avatar is "supposed" to be: updated right after saving so the
  // editor doesn't flash back to the old picture before the server event lands.
  const [avatarBase, setAvatarBase] = createSignal<ImageValue>(
    props.user.animatedAvatarURL,
  );
  createEffect(
    on(
      () => props.user.animatedAvatarURL,
      (url) => {
        setAvatarBase(url);
        if (!form.controls.avatar.isDirty) form.controls.avatar.setValue(url);
      },
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => profile.data,
      (data) => {
        if (!data) return;
        form.controls.banner.setValue(data.animatedBannerURL || null);
        form.controls.bio.setValue(data.content || "");
        setInitialBio([data.content || ""]);
      },
    ),
  );

  function reset() {
    form.controls.displayName.setValue(props.user.displayName);
    form.controls.avatar.setValue(avatarBase());
    if (profile.data) {
      form.controls.banner.setValue(profile.data.animatedBannerURL || null);
      form.controls.bio.setValue(profile.data.content || "");
      setInitialBio([profile.data.content || ""]);
    }
  }

  async function save() {
    const c = form.controls;
    const changes: API.DataEditUser = { remove: [] };

    if (c.displayName.isDirty) changes.display_name = c.displayName.value.trim();

    if (c.avatar.isDirty) {
      if (!c.avatar.value) changes.remove!.push("Avatar");
      else if (Array.isArray(c.avatar.value))
        changes.avatar = await client().uploadFile(
          "avatars",
          c.avatar.value[0],
          CONFIGURATION.DEFAULT_MEDIA_URL,
        );
    }

    if (c.bio.isDirty) {
      if (!c.bio.value) changes.remove!.push("ProfileContent");
      else (changes.profile ??= {}).content = c.bio.value;
    }

    let bannerUrl: string | null = null;
    if (c.banner.isDirty) {
      if (!c.banner.value) changes.remove!.push("ProfileBackground");
      else if (Array.isArray(c.banner.value)) {
        const id = await client().uploadFile(
          "backgrounds",
          c.banner.value[0],
          CONFIGURATION.DEFAULT_MEDIA_URL,
        );
        (changes.profile ??= {}).background = id;
        bannerUrl = `${CONFIGURATION.DEFAULT_MEDIA_URL}/backgrounds/${id}`;
      } else bannerUrl = c.banner.value;
    }

    await props.user.edit(changes);

    if (c.avatar.isDirty) {
      setAvatarBase(
        changes.avatar
          ? `${CONFIGURATION.DEFAULT_MEDIA_URL}/avatars/${changes.avatar}`
          : null,
      );
    }

    if (c.banner.isDirty && profile.data) {
      queryClient.setQueryData(["profile", props.user.id], {
        ...profile.data,
        animatedBannerURL: bannerUrl,
        bannerURL: bannerUrl,
      });
    }
  }

  const submit = Form2.useSubmitHandler(form, save, reset);

  const avatarSrc = usePreview(() => form.controls.avatar.value);
  const bannerSrc = usePreview(() => form.controls.banner.value);

  function set(control: typeof form.controls.avatar, value: ImageValue) {
    control.setValue(value);
    control.markDirty(true);
  }

  function pick(control: typeof form.controls.avatar) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = () => {
      if (input.files?.length) set(control, [input.files[0]]);
    };
    input.click();
  }

  return (
    <form onSubmit={submit}>
      <Card>
        <Banner
          type="button"
          style={bannerSrc() ? { "background-image": `url("${bannerSrc()}")` } : undefined}
          onClick={() => pick(form.controls.banner)}
          aria-label={t`Change banner`}
        >
          <Hover>
            <Symbol size={20}>photo_camera</Symbol>
            <Trans>Change banner</Trans>
          </Hover>
        </Banner>
        <Show when={bannerSrc()}>
          <RemoveBanner
            type="button"
            title={t`Remove banner`}
            onClick={() => set(form.controls.banner, null)}
          >
            <Symbol size={18}>close</Symbol>
          </RemoveBanner>
        </Show>

        <Body>
          <AvatarWrap>
          <AvatarButton
          type="button"
          onClick={() => pick(form.controls.avatar)}
          aria-label={t`Change avatar`}
        >
          <Avatar
            size={96}
            src={avatarSrc() ?? undefined}
            fallback={form.controls.displayName.value || props.user.username}
            frame={frameFor(props.user.id)}
          />
          <AvatarHover>
            <Symbol size={26}>photo_camera</Symbol>
          </AvatarHover>
        </AvatarButton>
        <Show when={avatarSrc()}>
          <RemoveAvatar
            type="button"
            title={t`Remove avatar`}
            onClick={() => set(form.controls.avatar, null)}
          >
            <Symbol size={16}>close</Symbol>
          </RemoveAvatar>
        </Show>
          </AvatarWrap>
          <NameInput
            value={form.controls.displayName.value ?? ""}
            placeholder={props.user.username}
            maxLength={32}
            aria-label={t`Display Name`}
            onInput={(e) => {
              form.controls.displayName.setValue(e.currentTarget.value);
              form.controls.displayName.markDirty(true);
            }}
          />
          <Handle>
            {props.user.username}#{props.user.discriminator}
            <Show when={!props.user.bot}>
              <a onClick={() => navigate("account")}>
                <Trans>Change username</Trans>
              </a>
            </Show>
          </Handle>

          <Label>
            <Trans>About me</Trans>
          </Label>
          <Form2.TextEditor
            initialValue={initialBio()}
            control={form.controls.bio}
            placeholder={t`Something cool about me...`}
          />
        </Body>
      </Card>

      <Show when={form.isDirty || form.isPending}>
        <SaveBar>
          <span>
            <Trans>You have unsaved changes</Trans>
          </span>
          <Show when={form.isPending}>
            <CircularProgress />
          </Show>
          <Form2.Reset group={form} onReset={reset} />
          <Form2.Submit group={form} requireDirty>
            <Trans>Save</Trans>
          </Form2.Submit>
        </SaveBar>
      </Show>
    </form>
  );
}

/**
 * Turn a form image value into something an <img> can show
 */
function usePreview(value: () => ImageValue) {
  const url = createMemo(() => {
    const v = value();
    if (Array.isArray(v)) {
      const blob = URL.createObjectURL(v[0]);
      onCleanup(() => URL.revokeObjectURL(blob));
      return blob;
    }
    return v;
  });
  return url;
}

const Card = styled("div", {
  base: {
    position: "relative",
    borderRadius: "20px",
    overflow: "hidden",
    background: "var(--md-sys-color-surface-container-low)",
    border: "1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 40%, transparent)",
  },
});

const Banner = styled("button", {
  base: {
    border: "none",
    padding: 0,
    margin: 0,
    outline: "none",
    position: "relative",
    display: "block",
    width: "100%",
    aspectRatio: "3 / 1",
    maxHeight: "200px",
    cursor: "pointer",
    backgroundColor: "#7c5cff",
    backgroundSize: "cover",
    backgroundPosition: "center",
    "&:hover > div, &:focus-visible > div": { opacity: 1 },
  },
});

const Hover = styled("div", { base: {
position: "absolute",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "8px",
  color: "#fff",
  fontSize: "14px",
  fontWeight: 700,
  background: "rgba(0,0,0,0.45)",
  opacity: 0,
  transition: "opacity .15s",
} });

const RemoveBanner = styled("button", {
  base: { border: "none", padding: 0, margin: 0,
  position: "absolute",
  display: "grid",
  placeItems: "center",
  borderRadius: "999px",
  cursor: "pointer",
  color: "#fff",
  background: "rgba(0,0,0,0.6)",
  "&:hover": { background: "#e5484d" }, top: "12px", right: "12px", width: "30px", height: "30px" },
});

const AvatarWrap = styled("div", {
  base: { position: "relative", width: "96px", marginTop: "-60px", marginBottom: "12px" },
});

const AvatarButton = styled("button", {
  base: {
    border: "none",
    padding: 0,
    margin: 0,
    outline: "none",
    position: "relative",
    display: "block",
    width: "96px",
    height: "96px",
    borderRadius: "999px",
    cursor: "pointer",
    boxShadow: "0 0 0 6px var(--md-sys-color-surface-container-low)",
    background: "var(--md-sys-color-surface-container-low)",
    "&:hover > div, &:focus-visible > div": { opacity: 1 },
  },
});

const AvatarHover = styled("div", {
  base: {
position: "absolute",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "8px",
  color: "#fff",
  fontSize: "14px",
  fontWeight: 700,
  background: "rgba(0,0,0,0.45)",
  opacity: 0,
  transition: "opacity .15s",
borderRadius: "999px",
},
});

const RemoveAvatar = styled("button", {
  base: { border: "none", padding: 0, margin: 0,
  position: "absolute",
  display: "grid",
  placeItems: "center",
  borderRadius: "999px",
  cursor: "pointer",
  color: "#fff",
  background: "rgba(0,0,0,0.6)",
  "&:hover": { background: "#e5484d" }, width: "26px", height: "26px", top: "0", right: "-6px" },
});

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "0 24px 24px",
  },
});

const NameInput = styled("input", {
  base: {
    border: "none",
    outline: "none",
    fontFamily: "inherit",
    background: "transparent",
    fontSize: "24px",
    fontWeight: 800,
    letterSpacing: "-0.01em",
    color: "var(--md-sys-color-on-surface)",
    padding: "4px 8px",
    marginInline: "-8px",
    borderRadius: "10px",
    "&:hover": { background: "var(--md-sys-color-surface-container)" },
    "&:focus": {
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "0 0 0 2px #7c5cff",
    },
  },
});

const Handle = styled("div", {
  base: {
    display: "flex",
    gap: "10px",
    fontSize: "14px",
    color: "var(--md-sys-color-on-surface-variant)",
    "& a": { color: "#a78bfa", fontWeight: 700, cursor: "pointer" },
    "& a:hover": { textDecoration: "underline" },
  },
});

const Label = styled("div", {
  base: {
    marginTop: "20px",
    marginBottom: "4px",
    fontSize: "12px",
    fontWeight: 800,
    textTransform: "uppercase",
    letterSpacing: "0.06em",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

const SaveBar = styled("div", {
  base: {
    position: "sticky",
    bottom: "16px",
    zIndex: 2,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    marginTop: "16px",
    padding: "10px 12px 10px 20px",
    borderRadius: "16px",
    fontSize: "14px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-highest)",
    boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
    "& > span": { flex: 1 },
  },
});
