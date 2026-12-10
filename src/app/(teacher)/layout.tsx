import React from 'react';
import PortalShell from '@/components/common/PortalShell';

export default function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PortalShell role="teacher">{children}</PortalShell>;
}
