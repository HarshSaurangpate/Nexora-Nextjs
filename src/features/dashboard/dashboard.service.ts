import { dashboardRepository } from './dashboard.repository';

export const dashboardService = {
  async getTeacherDashboard(teacherId: number) {
    return dashboardRepository.getTeacherDashboardData(teacherId);
  },

  async getStudentDashboard(studentId: number) {
    return dashboardRepository.getStudentDashboardData(studentId);
  },
};
