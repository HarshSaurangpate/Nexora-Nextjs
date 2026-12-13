import React from 'react';
import PortalShell from '@/components/common/PortalShell';

export default function AdminPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PortalShell role="admin">{children}</PortalShell>;
}
