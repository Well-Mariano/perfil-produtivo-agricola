import React, { Suspense, lazy } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ContentProvider } from './context/ContentContext';
import { HomePage } from './pages/HomePage';
import { CultureDashboardPage } from './pages/CultureDashboardPage';
import { IS_READONLY_MODE } from './config/appMode';

// Em modo público (VITE_READONLY=true), os módulos de edição não são carregados nem expostos
const VisualEditorPage = IS_READONLY_MODE
  ? null
  : lazy(() =>
      import('./pages/VisualEditorPage').then((m) => ({ default: m.VisualEditorPage }))
    );

const DataManagerPage = IS_READONLY_MODE
  ? null
  : lazy(() =>
      import('./pages/DataManagerPage').then((m) => ({ default: m.DataManagerPage }))
    );

const EditorLoadingFallback: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
    Carregando editor...
  </div>
);

export const App: React.FC = () => {
  return (
    <ContentProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/cultura/:cropId" element={<CultureDashboardPage />} />

          {!IS_READONLY_MODE && DataManagerPage && VisualEditorPage ? (
            <>
              <Route
                path="/editor/dados"
                element={
                  <Suspense fallback={<EditorLoadingFallback />}>
                    <DataManagerPage />
                  </Suspense>
                }
              />
              <Route
                path="/editor/:target"
                element={
                  <Suspense fallback={<EditorLoadingFallback />}>
                    <VisualEditorPage />
                  </Suspense>
                }
              />
            </>
          ) : null}

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </ContentProvider>
  );
};

export default App;
