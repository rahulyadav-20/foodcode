"use client";

import { useEffect } from "react";

import { forgetOffline } from "@/lib/offline/browser";

/** On the sign-in screen: the Counter page kept for bad internet must not stay for the next person. */
export function ForgetOffline() {
  useEffect(() => {
    void forgetOffline();
  }, []);
  return null;
}
