import { BioMarkdown } from "@revolt/ui/components/features/profiles/BioMarkdown";
import { EmailGate } from "@revolt/app/interface/EmailConfirm";
import { emailConfirmed } from "@revolt/common/lib/emailConfirm";
import { createFormControl, createFormGroup } from "solid-forms";
import { For, Show, Suspense, createEffect, createMemo, createSignal, lazy, on, onCleanup } from "solid-js";
import { createStore } from "solid-js/store";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useQuery, useQueryClient } from "@tanstack/solid-query";
import { API, User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { frameFor } from "@revolt/common/lib/gangio";
import { Avatar, Button, CircularProgress, Form2 } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useSettingsNavigation } from "../../Settings";
import { SaveBar } from "../../SaveBar";
import { type CropRect, ImageCropModal } from "./ImageCropModal";

/** Brings the 3D characters with it, so only when it is asked for */
const CharacterPicture = lazy(() => import("./CharacterPicture").then((m) => ({ default: m.CharacterPicture })));

type ImageValue = string | File[] | null;

/**
 * Inline profile editor: the card looks like your profile,
 * click the banner or avatar to change them, type to edit text.
 */
export function UserProfileEditor(props: { user: User }) {
  // Only your own profile waits for the email code; bots and viewing others don't
  const locked = () => props.user.self && !emailConfirmed();
  const { t, i18n } = useLingui();
  const tr = () => i18n().locale.startsWith("tr");
  const client = useClient();
  const queryClient = useQueryClient();
  const { navigate } = useSettingsNavigation();

  const profile = useQuery(() => ({
    queryKey: ["profile", props.user.id],
    queryFn: () => props.user.fetchProfile(),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  }));

  // the profile is often cached already (the user panel loads it), so start
  // with it: the bio editor only reads its first value when it's created
  const cached = profile.data;
  const cachedBio = cached?.content || "";
  const cachedBanner = cached?.animatedBannerURL || null;

  /* eslint-disable solid/reactivity */
  const form = createFormGroup({
    displayName: createFormControl(props.user.displayName),
    avatar: createFormControl<ImageValue>(props.user.animatedAvatarURL),
    banner: createFormControl<ImageValue>(cachedBanner),
    bio: createFormControl(cachedBio),
  });
  /* eslint-enable solid/reactivity */

  // What is saved right now. Updated the moment a save goes through, so the
  // editor never jumps back to old values while the server catches up.
  const [saved, setSaved] = createStore({
    displayName: props.user.displayName as string | undefined,
    avatar: props.user.animatedAvatarURL as ImageValue,
    banner: cachedBanner as ImageValue,
    bio: cachedBio,
  });
  const [initialBio, setInitialBio] = createSignal<readonly [string] | undefined>(
    cached ? [cachedBio] : undefined,
  );
  const [failed, setFailed] = createSignal(false);

  /** Put the saved bio into the editor (only when it really changed) */
  function loadBio(bio: string) {
    if (form.controls.bio.value !== bio || !initialBio()) {
      form.controls.bio.setValue(bio);
      setInitialBio([bio]);
      // filling the editor counts as typing in it; that's not a change
      setTimeout(() => {
        if (form.controls.bio.value === bio) form.controls.bio.markDirty(false);
      });
    }
  }

  // changes from the server (or another device): take them for fields you aren't editing
  createEffect(
    on(
      () => [props.user.displayName, props.user.animatedAvatarURL] as const,
      ([name, avatar]) => {
        if (form.isPending) return;
        setSaved({ displayName: name, avatar });
        if (!form.controls.displayName.isDirty) form.controls.displayName.setValue(name);
        if (!form.controls.avatar.isDirty) form.controls.avatar.setValue(avatar);
      },
      { defer: true },
    ),
  );
  createEffect(
    on(
      () => profile.data,
      (data) => {
        if (!data || form.isPending) return;
        const banner = data.animatedBannerURL || null;
        const bio = data.content || "";
        setSaved({ banner, bio });
        if (!form.controls.banner.isDirty) form.controls.banner.setValue(banner);
        if (!form.controls.bio.isDirty) loadBio(bio);
      },
    ),
  );

  /** Throw away edits and show what's saved */
  function discard() {
    const c = form.controls;
    for (const control of Object.values(c)) {
      control.markDirty(false);
      control.markTouched(false);
    }
    c.displayName.setValue(saved.displayName ?? "");
    c.avatar.setValue(saved.avatar);
    c.banner.setValue(saved.banner);
    loadBio(saved.bio);
    setFailed(false);
  }

  async function save() {
    const c = form.controls;
    const changes: API.DataEditUser = { remove: [] };
    const next = { ...saved };

    if (c.displayName.isDirty) {
      changes.display_name = c.displayName.value?.trim() || undefined;
      if (!changes.display_name) {
        delete changes.display_name;
        changes.remove!.push("DisplayName");
      }
      next.displayName = changes.display_name;
    }

    // upload both pictures at the same time
    const [avatarId, bannerId] = await Promise.all([
      c.avatar.isDirty && Array.isArray(c.avatar.value)
        ? client().uploadFile("avatars", c.avatar.value[0], CONFIGURATION.DEFAULT_MEDIA_URL)
        : undefined,
      c.banner.isDirty && Array.isArray(c.banner.value)
        ? client().uploadFile("backgrounds", c.banner.value[0], CONFIGURATION.DEFAULT_MEDIA_URL)
        : undefined,
    ]);

    if (c.avatar.isDirty) {
      if (!c.avatar.value) {
        changes.remove!.push("Avatar");
        next.avatar = null;
      } else if (avatarId) {
        changes.avatar = avatarId;
        next.avatar = `${CONFIGURATION.DEFAULT_MEDIA_URL}/avatars/${avatarId}`;
      }
    }

    if (c.bio.isDirty) {
      if (!c.bio.value) changes.remove!.push("ProfileContent");
      else (changes.profile ??= {}).content = c.bio.value;
      next.bio = c.bio.value || "";
    }

    if (c.banner.isDirty) {
      if (!c.banner.value) {
        changes.remove!.push("ProfileBackground");
        next.banner = null;
      } else if (bannerId) {
        (changes.profile ??= {}).background = bannerId;
        next.banner = `${CONFIGURATION.DEFAULT_MEDIA_URL}/backgrounds/${bannerId}`;
      }
    }

    if (!changes.remove!.length) delete changes.remove;
    await props.user.edit(changes);

    setSaved(next);
    // keep the cached profile in step, so nothing reloads the old bio or banner
    if (profile.data) {
      queryClient.setQueryData(["profile", props.user.id], {
        ...profile.data,
        content: next.bio,
        animatedBannerURL: next.banner as string | null,
        bannerURL: next.banner as string | null,
      });
    }
  }

  const submitForm = Form2.useSubmitHandler(form, save, () => {
    // saved: show the saved values, but keep the picked pictures on screen
    // (same image, no flash while the new URL loads)
    form.controls.displayName.setValue(saved.displayName ?? "");
    setFailed(false);
  });

  async function submit(e: Event) {
    setFailed(false);
    await submitForm(e);
    if (form.errors?.error) setFailed(true);
  }

  const avatarSrc = usePreview(() => form.controls.avatar.value);
  const bannerSrc = usePreview(() => form.controls.banner.value);

  function set(control: typeof form.controls.avatar, value: ImageValue) {
    control.setValue(value);
    control.markDirty(true);
  }

  const [crop, setCrop] = createSignal<{ image: HTMLImageElement; banner: boolean; file: File; url: string }>();
  const closeCrop = () => {
    const c = crop();
    if (c) URL.revokeObjectURL(c.url);
    setCrop(undefined);
  };
  onCleanup(() => { const c = crop(); if (c) URL.revokeObjectURL(c.url); });
  const [character, setCharacter] = createSignal(false);
  const [cropError, setCropError] = createSignal(false);
  let request = 0;
  onCleanup(() => request++);
  async function prepare(file: File, banner: boolean) {
    const id = ++request;
    setCropError(false);
    const original = () => set(banner ? form.controls.banner : form.controls.avatar, [file]);
    if (!["image/jpeg", "image/png"].includes(file.type)) return original();
    if (file.type === "image/png") {
      const header = await file.slice(0, 65536).text();
      if (id !== request) return;
      if (header.includes("acTL")) return original();
    }
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (id !== request) return;
      const stale = crop();
      if (stale) URL.revokeObjectURL(stale.url);
      setCrop({ image, banner, file, url });
      return;
    } catch { if (id === request) setCropError(true); }
    URL.revokeObjectURL(url);
  }
  function applyCrop(rect: CropRect | null) {
    const current = crop();
    if (!current) return;
    const { image, banner, file } = current;
    const control = banner ? form.controls.banner : form.controls.avatar;
    if (!rect) { set(control, [file]); closeCrop(); return; }
    const canvas = document.createElement("canvas");
    canvas.width = banner ? 1500 : 768;
    canvas.height = banner ? 500 : 768;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (crop() !== current) return;
      if (!blob) { setCropError(true); return; }
      set(control, [new File([blob], file.name, {type: blob.type})]);
      closeCrop();
    }, file.type, 0.94);
  }

  function pick(control: typeof form.controls.avatar) {
    // keep the input in the page until a picture is chosen: a loose input can be
    // collected while the file dialog is open, and then the pick never arrives
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.style.display = "none";
    const done = () => input.remove();
    input.onchange = () => {
      if (input.files?.length) void prepare(input.files[0], control === form.controls.banner);
      done();
    };
    input.addEventListener("cancel", done);
    document.body.appendChild(input);
    input.click();
  }

  return (
    <>
    <Show when={locked()}>
      <EmailGate
        variant="callout"
        title={<Trans>Confirm your email to edit your profile</Trans>}
        description={
          <Trans>
            Confirm your email before changing your display name, avatar, banner, bio or pronouns. You can still
            preview it here.
          </Trans>
        }
      />
    </Show>
    <fieldset disabled={locked()} style={{ all: "unset", display: "contents" }}>
    <p style={{ "font-size": "13px", color: "var(--md-sys-color-on-surface-variant)", "line-height": 1.55 }}>
      <Trans>Avatar 1:1 · 4 MB (Genesis 10 MB). Banner 3:1 · 6 MB (Genesis 20 MB). Adjust JPEG or PNG images before saving.</Trans>
    </p>
    <Show when={cropError()}><p role="alert"><Trans>Could not process this image.</Trans></p></Show>
    <Show when={crop()} keyed>{current =>
      <ImageCropModal
        image={current.image}
        banner={current.banner}
        onCancel={() => closeCrop()}
        onOriginal={() => applyCrop(null)}
        onApply={applyCrop}
      />
    }</Show>
    <Show when={character()}>
      <Suspense>
        <CharacterPicture onClose={() => setCharacter(false)} onApply={(file) => set(form.controls.avatar, [file])} />
      </Suspense>
    </Show>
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
          <AvatarRow>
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
          <Show when={props.user.self && !locked()}>
            <Button type="button" variant="tonal" size="small" onPress={() => setCharacter(true)}>
              <Symbol size={18}>face</Symbol>
              <Trans>Use your character</Trans>
            </Button>
          </Show>
          </AvatarRow>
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
          <details style={{"font-size":"13px","line-height":"1.6","overflow-wrap":"anywhere"}}>
            <summary style={{cursor:"pointer",color:"var(--md-sys-color-primary)"}}>
              {tr() ? "Profil kodları ve önizleme" : "Bio codes and preview"}
            </summary>
            <div style={{display:"grid",gap:"5px",padding:"10px 0"}}>
              <For each={[
                ["<tz:Europe/Istanbul>", tr() ? "Yerel saat" : "Live local time"],
                ["<birthday:05-21>", tr() ? "Doğum günü (ay-gün)" : "Birthday (month-day)"],
                ["<joined>", tr() ? "Gangio’ya katılma tarihi" : "Date you joined Gangio"],
                ["<streamtime>", tr() ? "Herkese açık yayın süresi" : "Public streaming time"],
                ["<spotify>", tr() ? "Dinlediğin şarkı" : "Current public track"],
                ["<github:username>", tr() ? "GitHub kullanıcı adın" : "Your GitHub username"],
                ["<t:1798761600:R>", tr() ? "Göreli zaman" : "Relative time"],
                ["**bold** · *italic* · `code`", "Markdown"],
              ]}>{row=><div><code style={{"user-select":"all"}}>{row[0]}</code> · {row[1]}</div>}</For>
            </div>
            <Show when={form.controls.bio.value}>
              <div style={{padding:"12px",background:"var(--md-sys-color-surface-container-high)","border-radius":"12px"}}>
                <BioMarkdown user={props.user} content={form.controls.bio.value} />
              </div>
            </Show>
          </details>
        </Body>
      </Card>

      <Show when={form.isDirty || form.isPending || failed()}>
        <SaveBar>
          <span>
            <Show when={failed()} fallback={<Trans>Careful, you have unsaved changes!</Trans>}>
              <span class="err">
                <Trans>Couldn't save your changes. Try again.</Trans>
              </span>
            </Show>
          </span>
          <button type="button" class="reset" disabled={form.isPending} onClick={discard}>
            <Trans>Reset</Trans>
          </button>
          <button type="button" class="save" disabled={form.isPending || !form.isDirty} onClick={submit}>
            <Show when={form.isPending}>
              <CircularProgress />
            </Show>
            <Trans>Save changes</Trans>
          </button>
        </SaveBar>
      </Show>
    </form>
    </fieldset>
    </>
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

const AvatarRow = styled("div", {
  base: { display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "12px", "& > button": { gap: "6px", marginBottom: "14px" } },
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
