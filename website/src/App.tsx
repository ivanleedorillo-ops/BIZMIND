import { useState } from 'react';
import type { RoleCode } from '@bizmind/features/headquarters/activity';
import { ArchitectureSection } from '@/components/ArchitectureSection';
import { FeaturesSection } from '@/components/FeaturesSection';
import { GallerySection } from '@/components/GallerySection';
import { HeroSection } from '@/components/HeroSection';
import { RoadmapSection } from '@/components/RoadmapSection';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { UpdatesAndCommunitySection } from '@/components/UpdatesAndCommunitySection';
import { WorkforceSection } from '@/components/WorkforceSection';

export function App() {
    const [selectedRole, setSelectedRole] = useState<RoleCode | null>(null);

    const handleSelectRole = (role: RoleCode) => {
        setSelectedRole((prev) => (prev === role ? null : role));
    };

    return (
        <div className="flex min-h-svh flex-col bg-background text-foreground">
            <SiteHeader />
            <main id="main-content" className="flex-1">
                <HeroSection
                    selectedRole={selectedRole}
                    onSelectRole={handleSelectRole}
                />
                <FeaturesSection />
                <RoadmapSection />
                <ArchitectureSection />
                <WorkforceSection
                    selectedRole={selectedRole}
                    onSelectRole={handleSelectRole}
                />
                <GallerySection />
                <UpdatesAndCommunitySection />
            </main>
            <SiteFooter />
        </div>
    );
}

export default App;
