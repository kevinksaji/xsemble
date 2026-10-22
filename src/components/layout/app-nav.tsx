"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu";
import type { NavItem } from "@/lib/auth/nav";

export function AppNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <NavigationMenu aria-label="Main" className="max-w-full justify-start">
      <NavigationMenuList className="justify-start gap-1 overflow-x-auto">
        {items.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <NavigationMenuItem key={item.href}>
              <NavigationMenuLink
                render={<Link href={item.href} />}
                active={active}
                aria-current={active ? "page" : undefined}
                className="px-2.5 py-1.5 whitespace-nowrap text-muted-foreground data-active:font-medium data-active:text-foreground"
              >
                {item.label}
                {item.badge ? (
                  <Badge className="tabular-nums">{item.badge}</Badge>
                ) : null}
              </NavigationMenuLink>
            </NavigationMenuItem>
          );
        })}
      </NavigationMenuList>
    </NavigationMenu>
  );
}
