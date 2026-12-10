import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  console.error(error);
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="font-display text-2xl">This page didn't load</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Something went wrong while loading your data. Please try again.
      </p>
      <Button
        className="mt-6"
        onClick={() => {
          router.invalidate();
          reset();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

export function RouteNotFound() {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="font-display text-2xl">Nothing here</h1>
      <p className="mt-2 text-sm text-muted-foreground">That page doesn't exist.</p>
      <Button asChild className="mt-6">
        <Link to="/home">Back to home</Link>
      </Button>
    </div>
  );
}
