// @vitest-environment jsdom
import { screen, render, fireEvent } from "@testing-library/react";
import { it, expect } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Landing from "../pages/Landing";
it("links to the interactive demo and supports keyboard-accessible theme controls", () => {
  render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>,
  );
  expect(
    screen.getByRole("link", { name: "Explore Demo" }).getAttribute("href"),
  ).toBe("/demo/demo");
  fireEvent.click(screen.getByRole("button", { name: "Switch theme" }));
  expect(document.documentElement.classList.contains("dark")).toBe(true);
});
