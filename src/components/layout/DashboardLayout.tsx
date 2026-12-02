import { Outlet, Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  User,
  FileText,
  ShoppingBag,
  Award,
  Settings,
  FolderOpen,
  Bot,
  Home,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useSEO } from "@/lib/seo";
import { Button } from "@/components/ui/button";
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
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";

const sidebarItems = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "Perfil", url: "/perfil", icon: User },
  { title: "Conteúdo", url: "/conteudo", icon: FileText },
  { title: "Compras", url: "/compras", icon: ShoppingBag },
  { title: "Certificados", url: "/certificados", icon: Award },
  { title: "Ficheiros", url: "/ficheiros", icon: FolderOpen },
  { title: "Assistente", url: "/assistente", icon: Bot },
  { title: "Configurações", url: "/configuracoes", icon: Settings },
];

function DashboardSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const location = useLocation();

  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Painel</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {sidebarItems.map((item) => (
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

export function DashboardLayout() {
  useSEO({ title: "Painel · Samuel Simão", noindex: true });
  const location = useLocation();
  const activeItem =
    sidebarItems.find((item) =>
      item.url === "/dashboard"
        ? location.pathname === "/dashboard"
        : location.pathname.startsWith(item.url),
    ) ?? sidebarItems[0];

  return (
    <SidebarProvider>
      <div className="min-h-[100dvh] flex w-full overflow-x-clip">
        <DashboardSidebar />
        <div className="min-w-0 flex-1 flex flex-col">
          <header className="sticky top-0 z-30 h-14 flex items-center gap-2 border-b border-border/60 bg-background/85 px-3 sm:px-4 backdrop-blur-md">
            <SidebarTrigger className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px]" />
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="font-semibold text-foreground shrink-0">Painel</span>
              <span aria-hidden="true" className="text-border shrink-0">·</span>
              <span className="truncate text-muted-foreground">{activeItem.title}</span>
            </div>
            <Button asChild variant="ghost" size="sm" className="ml-auto shrink-0 min-h-[40px]">
              <Link to="/">
                <Home className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Site público</span>
              </Link>
            </Button>
          </header>
          <main className="min-w-0 flex-1 p-4 sm:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
