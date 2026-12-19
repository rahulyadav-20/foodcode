/** Shown wherever food for this person is being made or checked. */
export function AllergyWarning({ allergy }: { allergy?: string | null }) {
  if (!allergy) return null;
  return (
    <p className="rounded-lg border-2 border-destructive bg-destructive/10 p-2 text-lg font-extrabold break-words text-destructive">
      Allergy: {allergy}
    </p>
  );
}
