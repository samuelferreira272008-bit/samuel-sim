import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminAI from "@/pages/admin/AdminAI";
import { ErrorBoundary } from "@/components/ErrorBoundary";

vi.mock("@/integrations/supabase/client", () => {
  const createChain = (resolved: { data: unknown; error: null }) => {
    const chain = {
      select: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: () => Promise.resolve(resolved),
      update: () => chain,
      eq: () => Promise.resolve({ error: null }),
      then: (resolve: (val: unknown) => void) => Promise.resolve(resolved).then(resolve),
    };
    return chain;
  };

  return {
    supabase: {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: "test-token" } },
        }),
      },
      from: vi.fn((table: string) => {
        if (table === "ai_settings") {
          return createChain({
            data: {
              id: "settings-1",
              enabled: true,
              instructions: "Instruções",
              max_context_items: 12,
              publishing_mode: "draft",
              brand_voice: "Voz direta",
            },
            error: null,
          });
        }
        return createChain({ data: [], error: null });
      }),
    },
  };
});

describe("AdminAI & ErrorBoundary resilience", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    if (typeof globalThis.ResizeObserver === "undefined") {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("renders AdminAI safely and switches all tabs even when backend returns HTML 200 fallback", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
      text: async () => "<!doctype html><html><body>SPA</body></html>",
    } as Response);

    render(
      <MemoryRouter>
        <AdminAI />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Gestor IA da Plataforma/i)).toBeInTheDocument();
      expect(screen.getByText(/Serviço backend do Gestor IA indisponível/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Estúdio de Posters/i }));
    expect(await screen.findByText(/Estúdio de Posters Editoriais/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Agentes & MCP/i }));
    expect(await screen.findByText(/Novo Token para Agente Externo/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Auditoria & Definições/i }));
    expect(await screen.findByText(/Registo de Ações da IA/i)).toBeInTheDocument();
  });

  it("renders AdminAI safely even when backend returns empty {} JSON", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      text: async () => "{}",
    } as Response);

    render(
      <MemoryRouter>
        <AdminAI />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Gestor IA da Plataforma/i)).toBeInTheDocument();
      expect(screen.getByText(/Rascunho padrão/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Agentes & MCP/i }));
    expect(await screen.findByText(/Sem tokens externos emitidos ainda/i)).toBeInTheDocument();
  });

  it("ErrorBoundary prevents white screen on uncaught component errors", () => {
    function BrokenChild(): never {
      throw new Error("Boom de teste");
    }

    render(
      <MemoryRouter>
        <ErrorBoundary>
          <BrokenChild />
        </ErrorBoundary>
      </MemoryRouter>,
    );

    expect(screen.getByText(/Não foi possível apresentar esta secção/i)).toBeInTheDocument();
    expect(screen.getByText(/Boom de teste/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Recarregar página/i })).toBeInTheDocument();
  });
});
