import React from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { ContentProvider } from './context/ContentContext';
import { HomePage } from './pages/HomePage';
import { CultureDashboardPage } from './pages/CultureDashboardPage';
import { VisualEditorPage } from './pages/VisualEditorPage';
import { DataManagerPage } from './pages/DataManagerPage';

export const App: React.FC = () => {
  return (
    <ContentProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/cultura/:cropId" element={<CultureDashboardPage />} />
          <Route path="/editor/dados" element={<DataManagerPage />} />
          <Route path="/editor/:target" element={<VisualEditorPage />} />
        </Routes>
      </HashRouter>
    </ContentProvider>
  );
};

export default App;
