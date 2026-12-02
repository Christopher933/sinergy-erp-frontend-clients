import { Component, EventEmitter, Input, OnInit, Output, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { ContractDocumentService } from '../../services/contract-document.service';
import { ContractDocument, DocumentStatus } from '../../models/contract-document.model';
import { LocalDatePipe } from '../../../../core/pipes/local-date.pipe';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { ContractDocumentUploadModalComponent } from '../contract-document-upload-modal/contract-document-upload-modal.component';
import { LucideAngularModule, Plus, Download, Trash2, FileText, Image, FileCheck, FileX, FolderOpen } from 'lucide-angular';

@Component({
  selector: 'app-contract-documents',
  standalone: true,
  imports: [
    CommonModule,
    LucideAngularModule,
    LocalDatePipe
  ],
  providers: [DatePipe],
  templateUrl: './contract-documents.component.html',
  styleUrls: ['./contract-documents.component.scss']
})
export class ContractDocumentsComponent implements OnInit {
  @Input() contractId!: string;
  /** Avisa a la ficha cuántos documentos hay (conteo en la pestaña). */
  @Output() countChange = new EventEmitter<number>();

  documents = signal<ContractDocument[]>([]);
  loading = signal(false);

  readonly Plus = Plus;
  readonly Download = Download;
  readonly Trash2 = Trash2;
  readonly FileText = FileText;
  readonly Image = Image;
  readonly FileCheck = FileCheck;
  readonly FileX = FileX;
  readonly FolderOpen = FolderOpen;

  constructor(
    private documentService: ContractDocumentService,
    private interceptorService: InterceptorService,
    private dialog: MatDialog
  ) {}

  ngOnInit() {
    this.loadDocuments();
  }

  loadDocuments() {
    this.loading.set(true);
    this.documentService.getContractDocuments(this.contractId).subscribe({
      next: (docs) => {
        this.documents.set(docs);
        this.loading.set(false);
        this.countChange.emit(docs?.length ?? 0);
      },
      error: () => {
        this.loading.set(false);
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: 'No se pudieron cargar los documentos'
        });
      }
    });
  }

  openUploadModal() {
    const dialogRef = this.dialog.open(ContractDocumentUploadModalComponent, {
      data: { contractId: this.contractId }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadDocuments();
      }
    });
  }

  deleteDocument(doc: ContractDocument) {
    if (!confirm(`¿Eliminar documento "${doc.file_name}"?`)) return;

    this.documentService.deleteDocument(this.contractId, doc.id).subscribe({
      next: () => {
        this.loadDocuments();
        this.interceptorService.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Documento eliminado'
        });
      },
      error: () => {
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: 'No se pudo eliminar el documento'
        });
      }
    });
  }

  updateStatus(doc: ContractDocument, status: DocumentStatus) {
    this.documentService.updateDocumentStatus(this.contractId, doc.id, { status }).subscribe({
      next: () => {
        this.loadDocuments();
        this.interceptorService.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Estado actualizado'
        });
      },
      error: () => {
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: 'No se pudo actualizar el estado'
        });
      }
    });
  }

  /** Tono para `.lp-status[data-tone]`. */
  getStatusTone(status: DocumentStatus): string {
    const toneMap: Record<DocumentStatus, string> = {
      'pending': 'warn',
      'approved': 'good',
      'rejected': 'bad'
    };
    return toneMap[status] ?? 'neutral';
  }

  /** Extensión corta para el ícono de tipo (PDF, JPG, DOC…). */
  getFileKind(doc: ContractDocument): string {
    const ext = (doc.file_name || '').split('.').pop()?.trim().toUpperCase() || '';
    if (ext && ext.length <= 4 && ext !== (doc.file_name || '').toUpperCase()) return ext;
    const mime = doc.mime_type || '';
    if (mime.includes('pdf')) return 'PDF';
    if (mime.startsWith('image/')) return 'IMG';
    return 'DOC';
  }

  /** Color del ícono según el tipo de archivo. */
  getFileTone(doc: ContractDocument): string {
    const mime = doc.mime_type || '';
    if (mime.includes('pdf')) return 'pdf';
    if (mime.startsWith('image/')) return 'img';
    if (mime.includes('sheet') || mime.includes('excel')) return 'xls';
    return 'doc';
  }

  getStatusLabel(status: DocumentStatus): string {
    const labels: Record<DocumentStatus, string> = {
      'pending': 'Pendiente',
      'approved': 'Aprobado',
      'rejected': 'Rechazado'
    };
    return labels[status];
  }

  getFileIcon(mimeType: string): any {
    if ((mimeType || '').startsWith('image/')) return this.Image;
    if ((mimeType || '').includes('pdf')) return this.FileText;
    return this.FileText;
  }

  formatFileSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }
}
