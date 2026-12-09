import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import VslSlot from "./VslSlot";

const props = { playerId: "thanks-player", videoId: "thanks-video", label: "Gracias" };
const getScript = () => document.querySelector<HTMLScriptElement>('script[src*="/players/thanks-player/"]');

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("VTurb lifecycle", () => {
  it("loads a fresh initialization script when returning to the thank-you page", () => {
    const first = render(<VslSlot {...props} />);
    const originalScript = getScript();
    expect(originalScript).not.toBeNull();
    expect(document.getElementById("vid-thanks-player")).not.toBeNull();
    first.unmount();
    expect(getScript()).toBeNull();
    expect(document.getElementById("vid-thanks-player")).toBeNull();
    render(<VslSlot {...props} />);
    expect(getScript()).not.toBeNull();
    expect(getScript()).not.toBe(originalScript);
  });

  it("retries a failed download and offers recovery after a second failure", () => {
    vi.useFakeTimers();
    render(<VslSlot {...props} />);
    act(() => { getScript()!.dispatchEvent(new Event("error")); });
    act(() => { vi.advanceTimersByTime(1000); });
    expect(getScript()).not.toBeNull();
    act(() => { getScript()!.dispatchEvent(new Event("error")); });
    expect(screen.getByRole("button", { name: "Reintentar video" })).toBeInTheDocument();
    act(() => { screen.getByRole("button").click(); });
    expect(getScript()).not.toBeNull();
  });

  it("cancels pending retries when leaving the page", () => {
    vi.useFakeTimers();
    const view = render(<VslSlot {...props} />);
    act(() => { getScript()!.dispatchEvent(new Event("error")); });
    view.unmount();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(getScript()).toBeNull();
  });
});
