import React from 'react';
import { RefreshCw, Settings } from 'lucide-react';
import { AcademicData } from '../types';
import type { AcademicSection } from './AcademicView';
import { HeaderIconButton, HeaderTabs, HeaderTitleRow } from './TabHeader';

// AcademicView는 처음 열 때 불러오므로(App의 lazy) 상단 바는 따로 둔다

/** 학사 탭의 하위 화면 (시간표는 수업 탭) */
export const ACADEMIC_SECTIONS: Array<{ id: AcademicSection; label: string }> = [
  { id: 'grades', label: '성적' },
  { id: 'graduation', label: '졸업 학점' },
];

/** 하위 탭을 보여 줄 만큼 불러온 학사 정보가 있는지 */
export const hasAcademicData = (academicData?: AcademicData): boolean =>
  !!academicData && (!!academicData.gradeSummary || (academicData.timetable || []).length > 0);

/**
 * 수업·학사 상단 바: 제목 · 최종 갱신 · 새로고침 · 설정 · 하위 탭
 * (sections가 둘 이상이고 불러온 학사 정보가 있을 때만 하위 탭)
 */
export const AcademicHeader: React.FC<{
  title: string;
  sections: Array<{ id: AcademicSection; label: string }>;
  academicData?: AcademicData;
  isLoading: boolean;
  onRefresh: () => void;
  section: AcademicSection;
  onSectionChange: (section: AcademicSection) => void;
  onOpenSettings: () => void;
}> = ({ title, sections, academicData, isLoading, onRefresh, section, onSectionChange, onOpenSettings }) => {
  const hasData = hasAcademicData(academicData);
  return (
    <>
      <HeaderTitleRow title={title} subtitle={hasData ? `최종 갱신 ${academicData.lastUpdated || '-'}` : undefined}>
        <HeaderIconButton label="학사 새로고침" onClick={onRefresh} disabled={isLoading}>
          <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
        </HeaderIconButton>
        <HeaderIconButton label="설정" onClick={onOpenSettings}>
          <Settings className="w-5 h-5" />
        </HeaderIconButton>
      </HeaderTitleRow>
      {hasData && sections.length > 1 && <HeaderTabs tabs={sections} active={section} onChange={onSectionChange} />}
    </>
  );
};
