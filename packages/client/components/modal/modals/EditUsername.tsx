import { createFormControl, createFormGroup } from "solid-forms";

import { Trans, useLingui } from "@lingui-solid/solid/macro";

import { Dialog, DialogProps, Form2 } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { AccountCard, Field } from "./MFAField";

import { useModals } from "..";
import { Modals } from "../types";

/**
 * Change account username
 */
export function EditUsernameModal(
  props: DialogProps & Modals & { type: "edit_username" },
) {
  const { t } = useLingui();
  const { showError } = useModals();

  const group = createFormGroup({
    // we don't expect it to change nor want it to
    // eslint-disable-next-line solid/reactivity
    username: createFormControl(props.client.user!.username, {
      required: true,
    }),
    currentPassword: createFormControl("", { required: true }),
  });

  async function onSubmit() {
    try {
      const previousDiscriminator = props.client.user!.discriminator;
      await props.client.user!.changeUsername(
        group.controls.username.value,
        group.controls.currentPassword.value,
      );

      props.onClose();

      if (props.client.user!.discriminator !== previousDiscriminator) {
        // open modal alerting user that discirminator changed
        // or just open a modal anyways with new uname?
        alert(
          // temporary solution
          `Your discriminator changed to ${props.client.user!.discriminator}`,
        );
      }
    } catch (err) {
      showError(err);
    }
  }

  const submit = Form2.useSubmitHandler(group, onSubmit);

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Change username</Trans>}
      actions={[
        { text: <Trans>Close</Trans> },
        {
          text: <Trans>Change</Trans>,
          onClick: () => {
            onSubmit();
            return false;
          },
          isDisabled: !Form2.canSubmit(group),
        },
      ]}
      isDisabled={group.isPending}
    >
      <form onSubmit={submit}>
        <AccountCard>
          <div class="head">
            <span class="icon">
              <Symbol size={20}>alternate_email</Symbol>
            </span>
            <div class="text">
              <strong>
                <Trans>Your username</Trans>
              </strong>
              <span>
                <Trans>People find and add you with it. The number after it can change if the name is taken.</Trans>
              </span>
            </div>
          </div>
          <div class="body">
            <Field
              control={group.controls.username}
              type="text"
              label={t`Username`}
              autocomplete="username"
              suffix={`#${props.client.user!.discriminator}`}
            />
            <Field
              control={group.controls.currentPassword}
              type="password"
              label={t`Current password`}
              autocomplete="current-password"
              focus={false}
            />
          </div>
        </AccountCard>
      </form>
    </Dialog>
  );
}
