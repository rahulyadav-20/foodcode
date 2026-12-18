import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActionState } from "@/lib/action-state";
import { ActionForm, FormMessage, SubmitButton } from "./action-form";
import { PhotoInput } from "./photo-input";
import { Thumb } from "./thumb";

type Action = (previous: ActionState, formData: FormData) => Promise<ActionState>;

export function PhotoManager({
  id,
  name,
  photoPath,
  art,
  uploadAction,
  removeAction,
}: {
  id: string;
  name: string;
  photoPath: string | null;
  art?: unknown;
  uploadAction: Action;
  removeAction: Action;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Photo</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-start gap-4">
        <Thumb name={name} photoPath={photoPath} art={art} size={120} />
        <div className="flex min-w-60 flex-1 flex-col gap-3">
          <ActionForm action={uploadAction} resetOnSuccess className="flex flex-col gap-2">
            <input type="hidden" name="id" value={id} />
            <PhotoInput label={photoPath ? "Replace photo" : "Add a photo"} />
            <FormMessage />
            <SubmitButton size="sm" className="self-start" pendingText="Uploading…">
              Upload photo
            </SubmitButton>
          </ActionForm>
          {photoPath ? (
            <ActionForm action={removeAction} className="flex flex-col gap-1">
              <input type="hidden" name="id" value={id} />
              <SubmitButton variant="outline" size="sm" className="self-start">
                Remove photo
              </SubmitButton>
              <FormMessage />
            </ActionForm>
          ) : (
            <p className="text-sm text-muted-foreground">
              Without a photo, the plate drawing is used.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
