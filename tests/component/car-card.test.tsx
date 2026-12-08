import { describe, expect, it, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { CarCard } from "@/components/car-card";
import { CurrencyProvider } from "@/lib/currency-context";
import type { Car } from "@/lib/cars-data";

const car: Car = {
  slug: "mercedes-280se-1972",
  name: "Mercedes 280SE",
  year: 1972,
  make: "Mercedes",
  model: "280SE",
  spec: "Automatic · Petrol",
  price: { amount: 9_800_000, currency: "PKR" },
  priceDisplay: "9.8 Million",
  image: "https://example.com/280se.jpg",
  mileage: "",
  engine: "",
  transmission: "",
  color: "",
  condition: "",
  location: "",
  description: "",
  seller: "Verified",
  category: "Collector",
};

const renderCard = (overrides: Partial<Car> = {}) =>
  render(
    <CurrencyProvider>
      <CarCard car={{ ...car, ...overrides }} />
    </CurrencyProvider>,
  );

describe("CarCard", () => {
  beforeEach(() => localStorage.clear());

  it("links to the car's detail page and shows year, name and price", () => {
    renderCard();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/cars/mercedes-280se-1972");
    expect(screen.getByRole("heading", { name: "1972 Mercedes 280SE" })).toBeInTheDocument();
    expect(screen.getByText("₨ 9,800,000")).toBeInTheDocument();
  });

  it("gives the photo meaningful alt text", () => {
    renderCard();
    // PopoutImage renders the thumbnail plus a hidden enlarged copy.
    expect(screen.getAllByAltText("1972 Mercedes 280SE").length).toBeGreaterThan(0);
  });

  it("uses the visitor's saved currency", async () => {
    localStorage.setItem("soulcars-currency", "USD");
    renderCard();
    expect(await screen.findByText("$ 35,280")).toBeInTheDocument();
  });

  it("shows a status label instead of a number for sold cars", () => {
    renderCard({ price: { amount: 0, currency: "PKR", label: "Sold" } });
    expect(screen.getByText("Sold")).toBeInTheDocument();
  });

  it("only shows the Featured badge on featured cars", () => {
    renderCard();
    expect(screen.queryByAltText("Featured")).not.toBeInTheDocument();
  });
});
