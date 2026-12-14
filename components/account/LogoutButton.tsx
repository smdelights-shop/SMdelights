"use client";

import { signOut } from "@/app/account/actions";
import { Button } from "@/components/ui/Button";
import { useCart } from "@/store/cart";

/** The cart lives in this browser, not the account: empty it on log out so the next person starts fresh. */
export function LogoutButton() {
  return (
    <form action={signOut} onSubmit={() => useCart.getState().clear()}>
      <Button variant="ghost" type="submit">Log out</Button>
    </form>
  );
}
