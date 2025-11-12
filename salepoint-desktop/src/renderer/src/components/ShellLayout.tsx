import React from 'react';
import { Layout, Button } from 'antd';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ShoppingCartOutlined, AppstoreOutlined, UserOutlined, SettingOutlined, FileTextOutlined, LogoutOutlined } from '@ant-design/icons';
import { useSession } from '../state/Session';

const { Header, Content } = Layout;

export const ShellLayout: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { cashierName, isLoggedIn, logout } = useSession();
  const location = useLocation();
  const nav = useNavigate();
  const hideBar = location.pathname.startsWith('/login') || location.pathname.startsWith('/setup-cashier');
  return (
    <Layout className="sp-app" style={{ height: '100vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {!hideBar && (
      <Header className="sp-toolbar">
        <div className="sp-tool-group">
          <Link to="/products"><Button className="sp-tool-btn green" icon={<AppstoreOutlined />} >Products</Button></Link>
          <Link to="/sell"><Button className="sp-tool-btn green" icon={<ShoppingCartOutlined />} >Open Tabs</Button></Link>
          <Link to="/orders"><Button className="sp-tool-btn blue" icon={<FileTextOutlined />} >Orders</Button></Link>
        </div>
        <div className="sp-tool-spacer" />
        <div className="sp-tool-group">
          {isLoggedIn ? (
            <>
              <Button className="sp-tool-btn green" icon={<UserOutlined />} >{cashierName}</Button>
              <Link to="/settings"><Button className="sp-tool-btn" icon={<SettingOutlined />} /></Link>
              <Button className="sp-tool-btn" icon={<LogoutOutlined />} onClick={() => { logout(); nav('/login'); }}>Logout</Button>
            </>
          ) : (
            <>
              <Link to="/settings"><Button className="sp-tool-btn green" icon={<SettingOutlined />} >Settings</Button></Link>
              <Link to="/login"><Button className="sp-tool-btn" icon={<UserOutlined />} >Login</Button></Link>
            </>
          )}
        </div>
      </Header>
      )}
      <Content className="sp-content" style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>{children}</Content>
    </Layout>
  );
};
