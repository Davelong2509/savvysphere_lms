"use client";

import { Button, ErrorState, PageTitle } from "@/components/ui";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return <><PageTitle title="Workspace unavailable" /><ErrorState>This page could not load.</ErrorState><Button onClick={reset}>Try again</Button></>;
}
