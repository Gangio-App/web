import { createFormControl, createFormGroup } from "solid-forms";

import { Trans, useLingui } from "@lingui-solid/solid/macro";

import { Dialog, DialogProps, Form2 } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { AccountCard, Field } from "./MFAField";

import { useModals } from "..";
import { Modals } from "../types";

/**
 * Change account email address
 */
export function EditEmailModal(
  props: DialogProps & Modals & { type: "edit_email" },
) {
  const { t } = useLingui();
  const { showError } = useModals();

  const group = createFormGroup({
    email: createFormControl("", { required: true }),
    currentPassword: createFormControl("", { required: true }),
  });

  async function onSubmit() {
    try {
      await props.client.account.changeEmail(
        group.controls.email.value,
        group.controls.currentPassword.value,
      );

      props.onClose();
    } catch (err) {
      showError(err);
    }
  }

  const submit = Form2.useSubmitHandler(group, onSubmit);

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Change login email</Trans>}
      actions={[
        { text: <Trans>Close</Trans> },
        {
          text: <Trans>Send email</Trans>,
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
              <Symbol size={20}>mail</Symbol>
            </span>
            <div class="text">
              <strong>
                <Trans>Your login email</Trans>
              </strong>
              <span>
                <Trans>We'll send a link to the new address. It changes once you open it.</Trans>
              </span>
            </div>
          </div>
          <div class="body">
            <Field
              control={group.controls.email}
              type="email"
              label={t`New email`}
              autocomplete="email"
              placeholder={t`someone@example.com`}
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
