import { Outlet, Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  FileText,
  Users,
  Tag,
  Mail,
  MessageSquare,
  Activity,
  BarChart3,
  Bell,
  Bot,
  Archive,
  CreditCard,
  Award,
  Boxes,
  Building2,
  Settings,
  Home,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useSEO } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";

const adminItems = [
  { title: "Dashboard", url: "/admin", icon: LayoutDashboard },
  { title: "Analytics", url: "/admin/analytics", icon: BarChart3 },
  { title: "Gestor IA", url: "/admin/assistente", icon: Bot },
  { title: "Backups", url: "/admin/backups", icon: Archive },
  { title: "Pagamentos", url: "/admin/manual-payments", icon: CreditCard },
  { title: "Notificações", url: "/admin/notificacoes", icon: Bell },
  { title: "Conteúdo (Blog)", url: "/admin/conteudo", icon: FileText },
  { title: "Repositórios", url: "/admin/projetos", icon: Boxes },
  { title: "Produtos & Loja", url: "/admin/ofertas", icon: Tag },
  { title: "Empresas", url: "/admin/empresas", icon: Building2 },
  { title: "Membros", url: "/admin/membros", icon: Users },
  { title: "Certificados", url: "/admin/certificados", icon: Award },
  { title: "Newsletter", url: "/admin/newsletter", icon: Mail },
  { title: "Contactos", url: "/admin/contactos", icon: MessageSquare },
  { title: "System Logs", url: "/admin/logs", icon: Activity },
  { title: "Sobre, Legal & Settings", url: "/admin/settings", icon: Settings },
];

function AdminSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";

  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        <div className="flex items-center gap-2 px-4 py-3">
          {!collapsed && (
            <span className="text-sm font-bold text-sidebar-foreground">
              Admin <span className="font-normal text-muted-foreground">· Sistema</span>
            </span>
          )}
        </div>
        <SidebarGroup>
          <SidebarGroupLabel>Gestão</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {adminItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.url}
                      end
                      className="hover:bg-sidebar-accent"
                      activeClassName="bg-sidebar-accent text-sidebar-primary font-medium"
                    >
                      <item.icon className="mr-2 h-4 w-4" />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}

export function AdminLayout() {
  useSEO({ title: "Administração · Samuel Simão", noindex: true });
  const location = useLocation();
  const activeItem =
    adminItems.find((item) =>
      item.url === "/admin"
        ? location.pathname === "/admin"
        : location.pathname.startsWith(item.url),
    ) ?? adminItems[0];

  return (
    <SidebarProvider>
      <div className="min-h-[100dvh] flex w-full overflow-x-clip">
        <AdminSidebar />
        <div className="min-w-0 flex-1 flex flex-col">
          <header className="sticky top-0 z-30 h-14 flex items-center gap-2 border-b border-border/60 bg-background/85 px-3 sm:px-4 backdrop-blur-md">
            <SidebarTrigger className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px]" />
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="font-semibold text-foreground shrink-0">Administração</span>
              <span aria-hidden="true" className="text-border shrink-0">·</span>
              <span className="truncate text-muted-foreground">{activeItem.title}</span>
            </div>
            <Button asChild variant="ghost" size="sm" className="ml-auto shrink-0 min-h-[40px]">
              <Link to="/">
                <Home className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Site público</span>
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm" className="shrink-0 min-h-[40px]">
              <Link to="/dashboard">
                <LayoutDashboard className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Painel</span>
              </Link>
            </Button>
          </header>
          <main className="min-w-0 flex-1 p-4 sm:p-6">
            <ErrorBoundary
              resetKey={location.pathname}
              fallbackTitle="Erro ao carregar esta página de administração"
              homeHref="/admin"
              homeLabel="Ir para Dashboard"
            >
              <Outlet />
            </ErrorBoundary>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
